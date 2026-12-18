// Test d'intégration : demande les services de développement (`pnpm infra:up`).
// Sous-comptes (boutiques) des comptes Pro : DS-04 §10.1 et §3.1 ligne 9, DS-03 §1.1, DAT §8, §9,
// §10 ; décisions n° 67, 93, 104 et 105.
import { randomUUID } from 'node:crypto';
import type { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import sharp from 'sharp';
import { io, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TokenService } from '../src/core/auth/token.service.js';
import { SettingsService as SettingsServiceRef } from '../src/core/settings/settings.service.js';
import { QUEUES } from '../src/core/jobs/queues.js';
import { WorkerModule } from '../src/worker.module.js';
import {
  accountBody,
  call,
  createBranch,
  createUser,
  fileForm,
  resetData,
  setSetting,
  startApi,
  testImage,
  uploadImage,
  type TestApi,
} from './helpers.js';

interface SubAccount {
  id: string;
  accountId: string;
  businessName: string;
  logo: { mime: string; size: number } | null;
  version: number;
}

interface Account {
  id: string;
  version: number;
  offer: string;
  email: string;
}

let api: TestApi;
let branchA: string;
let branchB: string;
let commercialAId: string;
let superAdmin: string;
let commercialA: string;
let commercialB: string;

async function tokenFor(userId: string): Promise<string> {
  const user = await api.prisma.user.findUniqueOrThrow({ where: { id: userId } });
  return api.app
    .get(TokenService)
    .signAccess({ userId, sessionId: randomUUID(), authVersion: user.authVersion }, 600);
}

/** Compte client neuf de l'agence A suivi par le Commercial A, Pro par défaut, accès copiés */
async function createAccount(
  overrides: Record<string, unknown> = {},
): Promise<{ account: Account; password: string }> {
  const response = await call<{ account: Account; password: string }>(api, 'POST', '/accounts', {
    token: superAdmin,
    body: await accountBody(
      api,
      branchA,
      { salesRepId: commercialAId, offer: 'PRO', ...overrides },
      superAdmin,
    ),
  });
  expect(response.status, JSON.stringify(response.body)).toBe(201);
  return response.body;
}

/** Jeton du propriétaire (connexion au portail avec les accès copiés, décision n° 70) */
async function ownerToken(account: Account, password: string): Promise<string> {
  const login = await call<{ accessToken: string }>(api, 'POST', '/auth/login', {
    body: { identifier: account.email, password },
  });
  expect(login.status, JSON.stringify(login.body)).toBe(200);
  return login.body.accessToken;
}

const staffPath = (accountId: string, rest = '') => `/accounts/${accountId}/sub-accounts${rest}`;

async function staffCreate(
  accountId: string,
  businessName: string,
  logoFileId?: string | null,
  token = superAdmin,
) {
  return call<SubAccount>(api, 'POST', staffPath(accountId), {
    token,
    body: { businessName, ...(logoFileId !== undefined && { logoFileId }) },
  });
}

async function staffCreateOk(accountId: string, businessName: string, withLogo = false) {
  const logoFileId = withLogo
    ? await uploadImage(api, superAdmin, '/accounts/sub-account-files')
    : undefined;
  const response = await staffCreate(accountId, businessName, logoFileId);
  expect(response.status, JSON.stringify(response.body)).toBe(201);
  return response.body;
}

/** Image PNG assez lourde pour dépasser un petit plafond (bruit : incompressible) */
function heavyImage(): Promise<Buffer> {
  return sharp({
    create: {
      width: 400,
      height: 400,
      channels: 3,
      background: 'white',
      noise: { type: 'gaussian', mean: 128, sigma: 40 },
    },
  })
    .png()
    .toBuffer();
}

beforeAll(async () => {
  api = await startApi();
  await resetData(api);
  branchA = await createBranch(api, 'T_SHOPS_A');
  branchB = await createBranch(api, 'T_SHOPS_B');
  superAdmin = await tokenFor(
    (await createUser(api, { roles: ['SUPER_ADMIN'], scope: { global: true }, mfaEnabled: false }))
      .id,
  );
  commercialAId = (
    await createUser(api, { roles: ['COMMERCIAL'], scope: { branchIds: [branchA] } })
  ).id;
  commercialA = await tokenFor(commercialAId);
  commercialB = await tokenFor(
    (await createUser(api, { roles: ['COMMERCIAL'], scope: { branchIds: [branchB] } })).id,
  );
});

afterAll(async () => {
  await api.close();
});

describe('DS-04 §10.1, décision n° 104 : boutiques gérées par le personnel depuis la fiche du compte', () => {
  it('crée une boutique avec son logo, la liste, sert le logo, la modifie puis la supprime (audit et événements)', async () => {
    const { account } = await createAccount();
    const logoFileId = await uploadImage(api, commercialA, '/accounts/sub-account-files');
    const created = await staffCreate(account.id, '  Maison   Amira ', logoFileId, commercialA);
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    expect(created.body).toMatchObject({
      accountId: account.id,
      businessName: 'Maison Amira',
      logo: { mime: 'image/png', size: expect.any(Number) },
      version: 1,
    });
    const shop = created.body;

    const list = await call<SubAccount[]>(api, 'GET', staffPath(account.id), {
      token: commercialA,
    });
    expect(list.status).toBe(200);
    expect(list.body.map((s) => s.id)).toEqual([shop.id]);

    const logo = await fetch(`${api.url}${staffPath(account.id, `/${shop.id}/logo`)}`, {
      headers: { authorization: `Bearer ${commercialA}` },
    });
    expect(logo.status).toBe(200);
    expect(logo.headers.get('content-type')).toBe('image/png');
    expect(logo.headers.get('cache-control')).toBe('no-store');
    expect(logo.headers.get('x-content-type-options')).toBe('nosniff');
    expect((await logo.arrayBuffer()).byteLength).toBe(shop.logo!.size);

    // Nouveau nom et nouveau logo : l'ancien fichier est marqué supprimé (décision n° 67)
    const newLogo = await uploadImage(
      api,
      commercialA,
      '/accounts/sub-account-files',
      await testImage('red'),
    );
    const renamed = await call<SubAccount>(api, 'PATCH', staffPath(account.id, `/${shop.id}`), {
      token: commercialA,
      body: { version: 1, businessName: 'Maison Amira Déco', logoFileId: newLogo },
    });
    expect(renamed.status, JSON.stringify(renamed.body)).toBe(200);
    expect(renamed.body).toMatchObject({ businessName: 'Maison Amira Déco', version: 2 });
    expect(
      (await api.prisma.file.findUniqueOrThrow({ where: { id: logoFileId } })).deletedAt,
    ).not.toBeNull();
    expect(await api.prisma.file.findUniqueOrThrow({ where: { id: newLogo } })).toMatchObject({
      linkedType: 'sub_account',
      linkedId: shop.id,
    });

    // Logo retiré
    const bare = await call<SubAccount>(api, 'PATCH', staffPath(account.id, `/${shop.id}`), {
      token: commercialA,
      body: { version: 2, logoFileId: null },
    });
    expect(bare.status).toBe(200);
    expect(bare.body.logo).toBeNull();
    expect(bare.body.version).toBe(3);
    expect(
      (await call(api, 'GET', staffPath(account.id, `/${shop.id}/logo`), { token: commercialA }))
        .status,
    ).toBe(404);

    // Version périmée : 409
    const stale = await call(api, 'PATCH', staffPath(account.id, `/${shop.id}`), {
      token: commercialA,
      body: { version: 1, businessName: 'Autre' },
    });
    expect(stale.status).toBe(409);
    expect(stale.body).toMatchObject({ code: 'VERSION_CONFLICT' });

    // Suppression douce (décision n° 67)
    const deleted = await call(api, 'DELETE', staffPath(account.id, `/${shop.id}?version=3`), {
      token: commercialA,
    });
    expect(deleted.status).toBe(204);
    expect(
      (await call<SubAccount[]>(api, 'GET', staffPath(account.id), { token: commercialA })).body,
    ).toEqual([]);
    const row = await api.prisma.subAccount.findUniqueOrThrow({ where: { id: shop.id } });
    expect(row.deletedAt).not.toBeNull();

    const audits = await api.prisma.auditLog.findMany({
      where: { targetType: 'sub_account', targetId: shop.id },
      orderBy: { id: 'asc' },
    });
    expect(audits.map((a) => a.action)).toEqual([
      'accounts.sub_account.created',
      'accounts.sub_account.updated',
      'accounts.sub_account.updated',
      'accounts.sub_account.deleted',
    ]);
    const events = await api.prisma.outboxEvent.findMany({
      where: { aggregateId: shop.id },
      orderBy: { id: 'asc' },
    });
    expect(events.map((e) => e.eventType)).toEqual([
      'accounts.sub_account.created',
      'accounts.sub_account.updated',
      'accounts.sub_account.updated',
      'accounts.sub_account.deleted',
    ]);
    expect(events[0]!.payload).toMatchObject({
      subAccountId: shop.id,
      accountId: account.id,
      branchId: branchA,
      salesRepId: commercialAId,
    });
  });

  it('décision n° 104 : le nom est unique dans le compte sans tenir compte de la casse, et libéré après suppression', async () => {
    const { account } = await createAccount();
    const first = await staffCreateOk(account.id, 'Maison Amira');
    const duplicate = await staffCreate(account.id, 'maison  AMIRA');
    expect(duplicate.status).toBe(409);
    expect(duplicate.body).toMatchObject({
      code: 'SUB_ACCOUNT_NAME_TAKEN',
      errors: [expect.objectContaining({ path: 'businessName', code: 'SUB_ACCOUNT_NAME_TAKEN' })],
    });
    const second = await staffCreateOk(account.id, 'Maison Bis');
    const renamed = await call(api, 'PATCH', staffPath(account.id, `/${second.id}`), {
      token: superAdmin,
      body: { version: second.version, businessName: 'MAISON AMIRA' },
    });
    expect(renamed.status).toBe(409);
    // Changer seulement la casse de son propre nom reste permis
    const recased = await call<SubAccount>(api, 'PATCH', staffPath(account.id, `/${first.id}`), {
      token: superAdmin,
      body: { version: first.version, businessName: 'MAISON AMIRA' },
    });
    expect(recased.status).toBe(200);
    expect(recased.body.businessName).toBe('MAISON AMIRA');

    await call(
      api,
      'DELETE',
      staffPath(account.id, `/${first.id}?version=${recased.body.version}`),
      {
        token: superAdmin,
      },
    );
    expect((await staffCreate(account.id, 'Maison Amira')).status).toBe(201);
    // Un autre compte peut porter le même nom
    const other = (await createAccount()).account;
    expect((await staffCreate(other.id, 'Maison Amira')).status).toBe(201);
  });

  it('décision n° 105 : compte Lite, boutiques lisibles mais gelées ; de retour en Pro, toujours là', async () => {
    const { account } = await createAccount();
    const shop = await staffCreateOk(account.id, 'Gelée');
    const lite = await call<Account>(api, 'PUT', `/accounts/${account.id}/offer`, {
      token: superAdmin,
      body: { offer: 'LITE', version: account.version },
    });
    expect(lite.status).toBe(200);

    const list = await call<SubAccount[]>(api, 'GET', staffPath(account.id), { token: superAdmin });
    expect(list.status).toBe(200);
    expect(list.body.map((s) => s.id)).toEqual([shop.id]);
    const refusals = await Promise.all([
      staffCreate(account.id, 'Nouvelle'),
      call(api, 'PATCH', staffPath(account.id, `/${shop.id}`), {
        token: superAdmin,
        body: { version: shop.version, businessName: 'Renommée' },
      }),
      call(api, 'DELETE', staffPath(account.id, `/${shop.id}?version=${shop.version}`), {
        token: superAdmin,
      }),
    ]);
    for (const refusal of refusals) {
      expect(refusal.status).toBe(409);
      expect(refusal.body).toMatchObject({ code: 'SUB_ACCOUNTS_REQUIRE_PRO' });
    }

    const pro = await call<Account>(api, 'PUT', `/accounts/${account.id}/offer`, {
      token: superAdmin,
      body: { offer: 'PRO', version: lite.body.version },
    });
    expect(pro.status).toBe(200);
    expect(
      (await call<SubAccount[]>(api, 'GET', staffPath(account.id), { token: superAdmin })).body,
    ).toHaveLength(1);
    expect(
      (
        await call(api, 'PATCH', staffPath(account.id, `/${shop.id}`), {
          token: superAdmin,
          body: { version: shop.version, businessName: 'Dégelée' },
        })
      ).status,
    ).toBe(200);
  });

  it('décision n° 93 : compte hors portefeuille introuvable ; compte supprimé : ses boutiques aussi', async () => {
    const { account } = await createAccount();
    const shop = await staffCreateOk(account.id, 'Hors portefeuille');
    expect((await call(api, 'GET', staffPath(account.id), { token: commercialB })).status).toBe(
      404,
    );
    expect((await staffCreate(account.id, 'Hors agence', undefined, commercialB)).status).toBe(404);

    const deleted = await call(
      api,
      'DELETE',
      `/accounts/${account.id}?version=${account.version}`,
      {
        token: superAdmin,
      },
    );
    expect(deleted.status).toBe(204);
    const row = await api.prisma.subAccount.findUniqueOrThrow({ where: { id: shop.id } });
    expect(row.deletedAt).not.toBeNull();
  });

  it('logo : fichier d’un autre auteur, déjà utilisé ou d’un autre usage refusé (422), PDF refusé (415), trop lourd (413)', async () => {
    const { account } = await createAccount();
    const byCommercial = await uploadImage(api, commercialA, '/accounts/sub-account-files');
    const foreign = await staffCreate(account.id, 'Autre auteur', byCommercial);
    expect(foreign.status).toBe(422);
    expect(foreign.body).toMatchObject({
      code: 'FILE_NOT_FOUND',
      errors: [expect.objectContaining({ path: 'logoFileId' })],
    });
    const mine = await uploadImage(api, superAdmin, '/accounts/sub-account-files');
    expect((await staffCreate(account.id, 'Première', mine)).status).toBe(201);
    expect((await staffCreate(account.id, 'Seconde', mine)).status).toBe(422);
    // Une image de pièce légale ne sert pas de logo (usage différent)
    const document = await uploadImage(api, superAdmin, '/accounts/files');
    expect((await staffCreate(account.id, 'Pièce', document)).status).toBe(422);

    const pdf = await call(api, 'POST', '/accounts/sub-account-files', {
      token: superAdmin,
      body: fileForm(Buffer.from('%PDF-1.4\n%%EOF\n'), 'application/pdf', 'logo.pdf'),
    });
    expect(pdf.status).toBe(415);
    expect(pdf.body).toMatchObject({ code: 'FILE_TYPE_NOT_ALLOWED' });

    await setSetting(api, 'accounts.logo_max_bytes', 50_000);
    const heavy = await call(api, 'POST', '/accounts/sub-account-files', {
      token: superAdmin,
      body: fileForm(await heavyImage()),
    });
    expect(heavy.status).toBe(413);
    expect(heavy.body).toMatchObject({ code: 'FILE_TOO_LARGE' });
    await api.prisma.setting.deleteMany({ where: { key: 'accounts.logo_max_bytes' } });
    api.app.get(SettingsServiceRef).clear();
  });

  it('DAT §12 : la même clé anti-doublon ne crée qu’une boutique', async () => {
    const { account } = await createAccount();
    const key = randomUUID();
    const first = await call<SubAccount>(api, 'POST', staffPath(account.id), {
      token: superAdmin,
      body: { businessName: 'Unique' },
      headers: { 'Idempotency-Key': key },
    });
    const again = await call<SubAccount>(api, 'POST', staffPath(account.id), {
      token: superAdmin,
      body: { businessName: 'Unique' },
      headers: { 'Idempotency-Key': key },
    });
    expect(first.status).toBe(201);
    expect(again.status).toBe(201);
    expect(again.body.id).toBe(first.body.id);
    expect(again.headers.get('idempotent-replayed')).toBe('true');
    expect(await api.prisma.subAccount.count({ where: { accountId: account.id } })).toBe(1);
  });
});

describe('DS-04 §10.1 : le gérant Pro gère ses boutiques depuis le portail, sans validation (décision n° 104)', () => {
  it('crée, liste, modifie et supprime ses boutiques sur /sub-accounts ; le compte est celui de son périmètre', async () => {
    const { account, password } = await createAccount();
    const owner = await ownerToken(account, password);
    const logoFileId = await uploadImage(api, owner, '/sub-accounts/files');
    const created = await call<SubAccount>(api, 'POST', '/sub-accounts', {
      token: owner,
      body: { businessName: 'Ma marque', logoFileId },
    });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    expect(created.body).toMatchObject({ accountId: account.id, businessName: 'Ma marque' });
    const shop = created.body;

    const list = await call<SubAccount[]>(api, 'GET', '/sub-accounts', { token: owner });
    expect(list.body.map((s) => s.id)).toEqual([shop.id]);
    // Le personnel voit la même boutique depuis la fiche
    expect(
      (
        await call<SubAccount[]>(api, 'GET', staffPath(account.id), { token: commercialA })
      ).body.map((s) => s.id),
    ).toEqual([shop.id]);

    const logo = await call(api, 'GET', `/sub-accounts/${shop.id}/logo`, { token: owner });
    expect(logo.status).toBe(200);
    expect(logo.headers.get('content-type')).toBe('image/png');

    const renamed = await call<SubAccount>(api, 'PATCH', `/sub-accounts/${shop.id}`, {
      token: owner,
      body: { version: shop.version, businessName: 'Ma marque 2' },
    });
    expect(renamed.status).toBe(200);
    expect(renamed.body.businessName).toBe('Ma marque 2');

    // Une boutique d'un autre compte est introuvable
    const other = await createAccount();
    const foreign = await staffCreateOk(other.account.id, 'Étrangère');
    expect(
      (
        await call(api, 'PATCH', `/sub-accounts/${foreign.id}`, {
          token: owner,
          body: { version: 1 },
        })
      ).status,
    ).toBe(404);

    const deleted = await call(
      api,
      'DELETE',
      `/sub-accounts/${shop.id}?version=${renamed.body.version}`,
      {
        token: owner,
      },
    );
    expect(deleted.status).toBe(204);
    expect((await call<SubAccount[]>(api, 'GET', '/sub-accounts', { token: owner })).body).toEqual(
      [],
    );
  });

  it('décision n° 105 : le gérant d’un compte repassé en Lite lit ses boutiques mais ne les change plus', async () => {
    const { account, password } = await createAccount();
    const shop = await staffCreateOk(account.id, 'Avant Lite');
    const lite = await call<Account>(api, 'PUT', `/accounts/${account.id}/offer`, {
      token: superAdmin,
      body: { offer: 'LITE', version: account.version },
    });
    expect(lite.status).toBe(200);
    // Le propriétaire est devenu Marchand Lite : la fonction `pro.shops` lui est masquée (DS-03 §1.1 🔒 PRO)
    const liteOwner = await ownerToken(account, password);
    const refused = await call(api, 'GET', '/sub-accounts', { token: liteOwner });
    expect(refused.status).toBe(403);
    expect(refused.body).toMatchObject({ code: 'PERMISSION_DENIED' });
    // Le personnel, lui, voit la boutique gelée
    expect(
      (await call<SubAccount[]>(api, 'GET', staffPath(account.id), { token: superAdmin })).body.map(
        (s) => s.id,
      ),
    ).toEqual([shop.id]);
  });

  it('DS-04 §3.1 ligne 9 : le Confirmateur affecté ne voit que ses boutiques, le Comptable les voit toutes, aucun n’écrit', async () => {
    const { account } = await createAccount();
    const shopA = await staffCreateOk(account.id, 'Boutique A', true);
    const shopB = await staffCreateOk(account.id, 'Boutique B');
    const confirmateur = await tokenFor(
      (
        await createUser(api, {
          roles: ['PRO_CONFIRMATEUR'],
          audience: 'MERCHANT',
          scope: { accountIds: [account.id], subAccountIds: [shopA.id] },
        })
      ).id,
    );
    const comptable = await tokenFor(
      (
        await createUser(api, {
          roles: ['PRO_COMPTABLE'],
          audience: 'MERCHANT',
          scope: { accountIds: [account.id] },
        })
      ).id,
    );

    const assigned = await call<SubAccount[]>(api, 'GET', '/sub-accounts', { token: confirmateur });
    expect(assigned.status).toBe(200);
    expect(assigned.body.map((s) => s.id)).toEqual([shopA.id]);
    expect(
      (await call(api, 'GET', `/sub-accounts/${shopA.id}/logo`, { token: confirmateur })).status,
    ).toBe(200);
    const hidden = await call(api, 'GET', `/sub-accounts/${shopB.id}/logo`, {
      token: confirmateur,
    });
    expect(hidden.status).toBe(404);
    expect(hidden.body).toMatchObject({ code: 'SUB_ACCOUNT_NOT_FOUND' });

    const all = await call<SubAccount[]>(api, 'GET', '/sub-accounts', { token: comptable });
    expect(all.body.map((s) => s.id).sort()).toEqual([shopA.id, shopB.id].sort());

    for (const token of [confirmateur, comptable]) {
      const write = await call(api, 'POST', '/sub-accounts', {
        token,
        body: { businessName: 'Interdit' },
      });
      expect(write.status).toBe(403);
      expect(write.body).toMatchObject({ code: 'PERMISSION_DENIED' });
    }
  });

  it('un gérant Pro sans compte client dans son périmètre : 404 ACCOUNT_NOT_FOUND', async () => {
    const orphan = await tokenFor(
      (await createUser(api, { roles: ['PRO_GERANT'], audience: 'MERCHANT' })).id,
    );
    const response = await call(api, 'GET', '/sub-accounts', { token: orphan });
    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ code: 'ACCOUNT_NOT_FOUND' });
    expect(
      (
        await call(api, 'POST', '/sub-accounts/files', {
          token: orphan,
          body: fileForm(await testImage()),
        })
      ).status,
    ).toBe(404);
  });
});

describe('DAT §9 : écrans prévenus en direct (salle du compte et de l’agence)', () => {
  let worker: INestApplicationContext;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    worker = await NestFactory.createApplicationContext(WorkerModule.register([QUEUES.events]), {
      logger: false,
    });
  });

  afterAll(async () => {
    for (const socket of sockets) socket.disconnect();
    await worker.close();
  });

  function connect(token: string): Promise<Socket> {
    const socket = io(api.origin, {
      transports: ['websocket'],
      auth: { token },
      reconnection: false,
    });
    sockets.push(socket);
    return new Promise((resolve, reject) => {
      socket.once('connect', () => resolve(socket));
      socket.once('connect_error', reject);
    });
  }

  async function waitFor<T>(read: () => T, ok: (value: T) => boolean, ms = 8_000) {
    const end = Date.now() + ms;
    for (;;) {
      const value = read();
      if (ok(value)) return value;
      if (Date.now() > end) throw new Error(`Condition non atteinte : ${JSON.stringify(value)}`);
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }

  it('une boutique créée par le personnel arrive à l’écran du gérant (salle du compte) et à celui du commercial', async () => {
    const { account, password } = await createAccount();
    const owner = await ownerToken(account, password);
    const ownerScreen = await connect(owner);
    const commercialScreen = await connect(commercialA);
    const ownerMessages: unknown[] = [];
    const commercialMessages: unknown[] = [];
    ownerScreen.on('accounts.sub_account.changed', (m: unknown) => ownerMessages.push(m));
    commercialScreen.on('accounts.sub_account.changed', (m: unknown) => commercialMessages.push(m));

    const shop = await staffCreateOk(account.id, 'En direct');
    const expected = { id: shop.id, accountId: account.id, version: 1 };
    await waitFor(
      () => ownerMessages,
      (messages) => messages.some((m) => (m as { id: string }).id === shop.id),
    );
    expect(ownerMessages).toContainEqual(expected);
    await waitFor(
      () => commercialMessages,
      (messages) => messages.some((m) => (m as { id: string }).id === shop.id),
    );
    expect(commercialMessages).toContainEqual(expected);
  });
});
