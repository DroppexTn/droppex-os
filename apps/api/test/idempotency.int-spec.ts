// Test d'intégration : demande les services de développement (`pnpm infra:up`).
// Anti-doublon des requêtes `Idempotency-Key` (DAT §6 étape 4, §8, §12), sur `POST /accounts`.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TokenService } from '../src/core/auth/token.service.js';
import {
  IDEMPOTENCY_ABANDON_AFTER_MS,
  IDEMPOTENCY_RETENTION_MS,
  IdempotencyStore,
} from '../src/core/idempotency/idempotency.store.js';
import { requestHash } from '../src/core/idempotency/request-fingerprint.js';
import {
  accountBody,
  call,
  createBranch,
  createUser,
  resetData,
  startApi,
  type TestApi,
} from './helpers.js';

let api: TestApi;
let branch: string;
let superAdminId: string;
let superAdmin: string;
let commercial: string;

type Created = { account: { id: string; businessName: string }; password: string | null };

async function tokenFor(userId: string): Promise<string> {
  const user = await api.prisma.user.findUniqueOrThrow({ where: { id: userId } });
  return api.app
    .get(TokenService)
    .signAccess({ userId, sessionId: randomUUID(), authVersion: user.authVersion }, 600);
}

function create(body: Record<string, unknown>, key?: string, token = superAdmin) {
  return call<Created & { code?: string; errors?: unknown[] }>(api, 'POST', '/accounts', {
    token,
    body,
    headers: key === undefined ? {} : { 'Idempotency-Key': key },
  });
}

const accountsNamed = (businessName: string) =>
  api.prisma.account.count({ where: { businessName, deletedAt: null } });

beforeAll(async () => {
  api = await startApi();
  await resetData(api);
  branch = await createBranch(api, 'T_IDEM');
  superAdminId = (
    await createUser(api, { roles: ['SUPER_ADMIN'], scope: { global: true }, mfaEnabled: false })
  ).id;
  superAdmin = await tokenFor(superAdminId);
  commercial = await tokenFor(
    (await createUser(api, { roles: ['COMMERCIAL'], scope: { branchIds: [branch] } })).id,
  );
});

beforeEach(() => api.mailbox.clear());

afterAll(async () => {
  await api.close();
});

describe('DAT §12 : la même clé renvoie la première réponse', () => {
  it('rejouer la création renvoie le même compte et le même mot de passe, sans second compte', async () => {
    const key = randomUUID();
    const body = await accountBody(api, branch, { businessName: 'Idem Rejeu' }, superAdmin);
    const first = await create(body, key);
    expect(first.status).toBe(201);
    expect(first.headers.get('idempotent-replayed')).toBeNull();

    const again = await create(body, key);
    expect(again.status).toBe(201);
    expect(again.headers.get('idempotent-replayed')).toBe('true');
    expect(again.headers.get('cache-control')).toBe('no-store');
    expect(again.body).toEqual(first.body);
    expect(await accountsNamed('Idem Rejeu')).toBe(1);
  });

  it('la réponse enregistrée est chiffrée : le mot de passe provisoire n’est pas lisible en base', async () => {
    const key = randomUUID();
    const body = await accountBody(api, branch, { businessName: 'Idem Chiffré' }, superAdmin);
    const created = await create(body, key);
    expect(created.body.password).toBeTruthy();
    const row = await api.prisma.idempotencyKey.findFirstOrThrow({ where: { key } });
    expect(row).toMatchObject({ status: 'COMPLETED', responseStatus: 201 });
    expect(row.scope).toBe(`${superAdminId}:POST:/api/v1/accounts`);
    expect(row.responseBodyEnc).not.toContain(created.body.password!);
    expect(row.responseBodyEnc).not.toContain('Idem Chiffré');
  });

  it('la même clé avec un autre contenu est refusée, sans rien créer', async () => {
    const key = randomUUID();
    const body = await accountBody(api, branch, { businessName: 'Idem Contenu' }, superAdmin);
    expect((await create(body, key)).status).toBe(201);
    const other = await create({ ...body, businessName: 'Idem Autre' }, key);
    expect(other.status).toBe(422);
    expect(other.body.code).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(await accountsNamed('Idem Autre')).toBe(0);
  });

  it('la clé appartient à son utilisateur : un autre ne reçoit jamais cette réponse', async () => {
    const key = randomUUID();
    const body = await accountBody(api, branch, { businessName: 'Idem Portée' }, superAdmin);
    expect((await create(body, key)).status).toBe(201);
    // Un commercial devient le responsable d'office (décision n° 93) : sans `salesRepId`
    const { salesRepId: _ignored, ...own } = await accountBody(
      api,
      branch,
      { businessName: 'Idem Portée' },
      commercial,
    );
    const theirs = await create(own, key, commercial);
    expect(theirs.status).toBe(201);
    expect(theirs.headers.get('idempotent-replayed')).toBeNull();
    expect(await accountsNamed('Idem Portée')).toBe(2);
  });

  it('deux envois simultanés de la même clé ne créent qu’un compte', async () => {
    const key = randomUUID();
    const body = await accountBody(api, branch, { businessName: 'Idem Simultané' }, superAdmin);
    const responses = await Promise.all([create(body, key), create(body, key), create(body, key)]);
    const created = responses.filter((r) => r.status === 201);
    expect(created.length).toBeGreaterThanOrEqual(1);
    for (const r of created) expect(r.body.account.id).toBe(created[0]!.body.account.id);
    for (const r of responses.filter((r) => r.status !== 201)) {
      expect(r.status).toBe(409);
      expect(r.body.code).toBe('IDEMPOTENCY_REQUEST_IN_PROGRESS');
    }
    expect(await accountsNamed('Idem Simultané')).toBe(1);
  });
});

describe('DAT §12 : ce qui est gardé, ce qui libère la clé', () => {
  it('un refus métier (409, 422) est gardé et renvoyé tel quel', async () => {
    const key = randomUUID();
    const taken = await accountBody(api, branch, { businessName: 'Idem Pris' }, superAdmin);
    expect((await create(taken)).status).toBe(201);
    // Même e-mail : 409 USER_IDENTIFIER_TAKEN
    const body = await accountBody(
      api,
      branch,
      { businessName: 'Idem Pris 2', email: taken.email },
      superAdmin,
    );
    const refused = await create(body, key);
    expect(refused.status).toBe(409);
    expect(refused.body.code).toBe('USER_IDENTIFIER_TAKEN');
    const replayed = await create(body, key);
    expect(replayed.status).toBe(409);
    expect(replayed.headers.get('idempotent-replayed')).toBe('true');
    expect(replayed.body).toMatchObject({
      code: 'USER_IDENTIFIER_TAKEN',
      errors: refused.body.errors,
    });
  });

  it('une panne (5xx) libère la clé : la nouvelle tentative crée le compte', async () => {
    const key = randomUUID();
    const body = await accountBody(
      api,
      branch,
      { businessName: 'Idem Panne', credentialsDelivery: 'EMAIL' },
      superAdmin,
    );
    api.mailbox.failing = true;
    expect((await create(body, key)).status).toBe(503);
    expect(await api.prisma.idempotencyKey.count({ where: { key } })).toBe(0);
    api.mailbox.failing = false;
    const retried = await create(body, key);
    expect(retried.status).toBe(201);
    expect(retried.headers.get('idempotent-replayed')).toBeNull();
    expect(await accountsNamed('Idem Panne')).toBe(1);
  });

  it('des données invalides (400) libèrent la clé', async () => {
    const key = randomUUID();
    const body = await accountBody(api, branch, { businessName: 'Idem Invalide' }, superAdmin);
    expect((await create({ ...body, inconnu: true }, key)).status).toBe(400);
    expect((await create(body, key)).status).toBe(201);
  });

  it('sans clé, la route marche comme avant ; une clé qui n’est pas un UUID est refusée', async () => {
    const body = await accountBody(api, branch, { businessName: 'Idem Sans' }, superAdmin);
    expect((await create(body)).status).toBe(201);
    const invalid = await create(body, 'commande-42');
    expect(invalid.status).toBe(400);
    expect(invalid.body.code).toBe('IDEMPOTENCY_KEY_INVALID');
    expect(await api.prisma.idempotencyKey.count()).toBeGreaterThan(0);
  });

  it('une réservation récente bloque, une réservation abandonnée est reprise après le délai', async () => {
    const body = await accountBody(api, branch, { businessName: 'Idem Abandon' }, superAdmin);
    // Réservations laissées par un appel interrompu (serveur arrêté pendant la requête)
    const reserve = (key: string, at: Date) =>
      api.prisma.idempotencyKey.create({
        data: {
          scope: `${superAdminId}:POST:/api/v1/accounts`,
          key,
          requestHash: requestHash({ path: '/api/v1/accounts', query: {}, body }),
          lockedAt: at,
          createdAt: at,
        },
      });
    const recent = randomUUID();
    await reserve(recent, new Date());
    const blocked = await create(body, recent);
    expect(blocked.status).toBe(409);
    expect(blocked.body.code).toBe('IDEMPOTENCY_REQUEST_IN_PROGRESS');

    const abandoned = randomUUID();
    await reserve(abandoned, new Date(Date.now() - IDEMPOTENCY_ABANDON_AFTER_MS - 1_000));
    const resumed = await create(body, abandoned);
    expect(resumed.status).toBe(201);
    expect(await accountsNamed('Idem Abandon')).toBe(1);
    expect(
      await api.prisma.idempotencyKey.findFirstOrThrow({ where: { key: abandoned } }),
    ).toMatchObject({ status: 'COMPLETED', responseStatus: 201 });
  });

  it('la purge de nuit retire les clés plus anciennes que leur durée de garde', async () => {
    // Clés récentes des tests précédents : gardées
    const kept = await api.prisma.idempotencyKey.count();
    const old = new Date(Date.now() - IDEMPOTENCY_RETENTION_MS - 1_000);
    const key = randomUUID();
    await api.prisma.idempotencyKey.create({
      data: { scope: 'test:POST:/purge', key, requestHash: 'x', lockedAt: old, createdAt: old },
    });
    expect(await api.app.get(IdempotencyStore).purge()).toBe(1);
    expect(await api.prisma.idempotencyKey.count({ where: { key } })).toBe(0);
    expect(await api.prisma.idempotencyKey.count()).toBe(kept);
  });
});
