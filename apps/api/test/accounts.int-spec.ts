// Test d'intégration : demande les services de développement (`pnpm infra:up`).
// Comptes clients (DS-07 §6.1, décisions n° 67, 68, 70 à 87), DAT §8, §10.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TokenService } from '../src/core/auth/token.service.js';
import { ENV } from '../src/core/config/config.module.js';
import type { Env } from '../src/core/config/env.js';
import {
  accountBody,
  call,
  createBranch,
  createUser,
  fileForm,
  freshIdentifiers,
  resetData,
  testImage,
  uploadDocument,
  startApi,
  type TestApi,
} from './helpers.js';

interface Account {
  id: string;
  version: number;
  status: string;
  prepaidBalance: number | null;
  offer: string;
  branchId: string;
  governorateId: string;
  email: string;
  phone1: string;
  note: string | null;
  payoutMethod: string;
  rib: string | null;
  salesRep: { id: string; name: string | null } | null;
  socialLinks: { network: string; url: string }[];
  pickupAddresses: {
    id: string;
    address: string;
    delegationId: string;
    governorateId: string | null;
  }[];
  documents: { id: string; kind: string; mime: string; size: number }[];
}

let api: TestApi;
let branchA: string;
let branchB: string;
let commercialAId: string;
let superAdmin: string;
let commercialA: string;
let directeur: string;

async function tokenFor(userId: string): Promise<string> {
  const user = await api.prisma.user.findUniqueOrThrow({ where: { id: userId } });
  return api.app
    .get(TokenService)
    .signAccess({ userId, sessionId: randomUUID(), authVersion: user.authVersion }, 600);
}

async function create(
  token: string,
  branchId: string,
  overrides: Record<string, unknown> = {},
): Promise<{ status: number; body: Record<string, unknown> }> {
  return call(api, 'POST', '/accounts', {
    token,
    body: await accountBody(api, branchId, overrides, token),
  });
}

async function createOk(
  overrides: Record<string, unknown> = {},
): Promise<{ account: Account; password: string | null }> {
  // Décision n° 93 : le Commercial de l'agence A en est responsable (il le voit et le gère)
  const response = await create(superAdmin, branchA, { salesRepId: commercialAId, ...overrides });
  expect(response.status, JSON.stringify(response.body)).toBe(201);
  return response.body as unknown as { account: Account; password: string | null };
}

/** Connexion au portail (sans en-tête back-office) avec les accès remis au propriétaire */
function portalLogin(identifier: string, password: string) {
  return call<{ accessToken?: string; code?: string }>(api, 'POST', '/auth/login', {
    body: { identifier, password },
  });
}

beforeAll(async () => {
  api = await startApi();
  await resetData(api);
  branchA = await createBranch(api, 'T_ACCOUNTS_A');
  branchB = await createBranch(api, 'T_ACCOUNTS_B');
  superAdmin = await tokenFor(
    (await createUser(api, { roles: ['SUPER_ADMIN'], scope: { global: true }, mfaEnabled: false }))
      .id,
  );
  commercialAId = (
    await createUser(api, { roles: ['COMMERCIAL'], scope: { branchIds: [branchA] } })
  ).id;
  commercialA = await tokenFor(commercialAId);
  directeur = await tokenFor(
    (
      await createUser(api, {
        roles: ['DIRECTEUR_COMMERCIAL'],
        scope: { global: true },
        mfaEnabled: false,
      })
    ).id,
  );
});

beforeEach(() => {
  api.mailbox.clear();
});

afterAll(async () => {
  await api.close();
});

describe('POST /accounts (DS-07 §6.1, décisions n° 70 à 87)', () => {
  it('crée le compte, son adresse de ramassage et le propriétaire MERCHANT (accès copiés)', async () => {
    const { account, password } = await createOk();
    expect(account).toMatchObject({ offer: 'LITE', status: 'ACTIVE', branchId: branchA });
    expect(account.pickupAddresses).toHaveLength(1);
    // Gouvernorat de la délégation de ramassage, lu par la façade geo (écran de la fiche)
    expect(account.pickupAddresses[0]!.governorateId).toBe(account.governorateId);
    expect(password).toEqual(expect.any(String));
    expect(api.mailbox.messages).toHaveLength(0);

    const owner = await api.prisma.user.findFirstOrThrow({
      where: { email: account.email },
      include: { roles: { include: { role: true } }, scopes: true },
    });
    expect(owner.audience).toBe('MERCHANT');
    expect(owner.phone).toBe(account.phone1);
    expect(owner.roles.map((r) => r.role.code)).toEqual(['MARCHAND_LITE']);
    expect(owner.scopes).toEqual([
      expect.objectContaining({ scopeType: 'ACCOUNT', scopeId: account.id }),
    ]);

    const login = await portalLogin(account.email, password!);
    expect(login.status).toBe(200);
    expect(login.body.accessToken).toEqual(expect.any(String));
  });

  it('n° 94 : le Directeur change l’offre ; rôle du propriétaire changé, sessions coupées, audit', async () => {
    const { account, password } = await createOk();
    const login = await portalLogin(account.email, password!);
    const ownerToken = login.body.accessToken!;
    const me = await call<{ account: unknown }>(api, 'GET', '/me', { token: ownerToken });
    expect(me.status).toBe(200);
    // Le portail affiche la raison sociale et l'offre du compte (DS-03, DS-04)
    expect(me.body.account).toEqual({
      id: account.id,
      businessName: expect.any(String),
      offer: 'LITE',
    });
    const ownerRoles = async () =>
      (
        await api.prisma.user.findFirstOrThrow({
          where: { email: account.email },
          include: { roles: { include: { role: true } } },
        })
      ).roles.map((r) => r.role.code);

    // Décision n° 94 : Validation seulement
    const refused = await call(api, 'PUT', `/accounts/${account.id}/offer`, {
      token: commercialA,
      body: { offer: 'PRO', version: account.version },
    });
    expect(refused.status).toBe(403);

    const pro = await call<Account>(api, 'PUT', `/accounts/${account.id}/offer`, {
      token: directeur,
      body: { offer: 'PRO', version: account.version },
    });
    expect(pro.status, JSON.stringify(pro.body)).toBe(200);
    expect(pro.body).toMatchObject({ offer: 'PRO', version: account.version + 1 });
    expect(await ownerRoles()).toEqual(['PRO_GERANT']);
    expect((await call(api, 'GET', '/me', { token: ownerToken })).status).toBe(401);
    const audit = await api.prisma.auditLog.findFirstOrThrow({
      where: { action: 'accounts.account.offer_changed', targetId: account.id },
    });
    expect(audit).toMatchObject({ before: { offer: 'LITE' }, after: { offer: 'PRO' } });

    // Version périmée : 409 ; même offre : rien à faire
    const stale = await call(api, 'PUT', `/accounts/${account.id}/offer`, {
      token: directeur,
      body: { offer: 'LITE', version: account.version },
    });
    expect(stale.status).toBe(409);
    const same = await call<Account>(api, 'PUT', `/accounts/${account.id}/offer`, {
      token: directeur,
      body: { offer: 'PRO', version: pro.body.version },
    });
    expect(same.body.version).toBe(pro.body.version);

    // Retour en Lite
    const lite = await call<Account>(api, 'PUT', `/accounts/${account.id}/offer`, {
      token: superAdmin,
      body: { offer: 'LITE', version: pro.body.version },
    });
    expect(lite.body.offer).toBe('LITE');
    expect(await ownerRoles()).toEqual(['MARCHAND_LITE']);

    // Reconnecté après le passage en Pro puis le retour en Lite : `GET /me` suit l'offre du compte
    const again = await portalLogin(account.email, password!);
    const meAgain = await call<{ account: { offer: string } }>(api, 'GET', '/me', {
      token: again.body.accessToken!,
    });
    expect(meAgain.body.account.offer).toBe('LITE');
  });

  it('n° 72 : offre Pro directement, propriétaire PRO_GERANT', async () => {
    const { account } = await createOk({ offer: 'PRO' });
    const owner = await api.prisma.user.findFirstOrThrow({
      where: { email: account.email },
      include: { roles: { include: { role: true } } },
    });
    expect(owner.roles.map((r) => r.role.code)).toEqual(['PRO_GERANT']);
  });

  it('n° 70 : accès par e-mail, lien du portail, aucun mot de passe renvoyé', async () => {
    const { account, password } = await createOk({ credentialsDelivery: 'EMAIL' });
    expect(password).toBeNull();
    const message = api.mailbox.messages.findLast((m) => m.to === account.email);
    const portal = api.app.get<Env>(ENV).PORTAL_URL;
    expect(message?.html).toContain(new URL('/login', portal).toString());
  });

  it('n° 70 : e-mail en panne, rien n’est créé (503)', async () => {
    api.mailbox.failing = true;
    const identifiers = freshIdentifiers();
    const response = await create(superAdmin, branchA, {
      ...identifiers,
      credentialsDelivery: 'EMAIL',
    });
    expect(response.status).toBe(503);
    expect(response.body).toMatchObject({ code: 'CREDENTIALS_EMAIL_FAILED' });
    expect(await api.prisma.account.count({ where: { email: identifiers.email } })).toBe(0);
    expect(await api.prisma.user.count({ where: { email: identifiers.email } })).toBe(0);
  });

  it('identifiant déjà pris : 409 sous phone1, aucun compte créé (une seule transaction)', async () => {
    const { account } = await createOk();
    const email = freshIdentifiers().email;
    const response = await create(superAdmin, branchA, { email, phone1: account.phone1 });
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({
      code: 'USER_IDENTIFIER_TAKEN',
      errors: [expect.objectContaining({ path: 'phone1' })],
    });
    expect(await api.prisma.account.count({ where: { email } })).toBe(0);
  });

  it('n° 73 et 74 : personne physique sans CIN ni date de naissance refusée', async () => {
    const response = await create(superAdmin, branchA, { cin: null, birthDate: null });
    expect(response.status).toBe(422);
    expect(response.body).toMatchObject({
      code: 'ACCOUNT_CIN_REQUIRED',
      errors: [
        expect.objectContaining({ path: 'cin' }),
        expect.objectContaining({ path: 'birthDate', code: 'ACCOUNT_BIRTH_DATE_REQUIRED' }),
      ],
    });
  });

  it('n° 74 : expéditeur de moins de 18 ans refusé', async () => {
    const response = await create(superAdmin, branchA, { birthDate: '2020-01-01' });
    expect(response.status).toBe(422);
    expect(response.body).toMatchObject({ code: 'ACCOUNT_UNDERAGE' });
  });

  it('n° 73 : personne morale sans RNE refusée, avec RNE acceptée', async () => {
    const refused = await create(superAdmin, branchA, {
      fiscalType: 'COMPANY',
      cin: null,
      birthDate: null,
    });
    expect(refused.status).toBe(422);
    expect(refused.body).toMatchObject({ code: 'ACCOUNT_RNE_REQUIRED' });
    await createOk({
      fiscalType: 'COMPANY',
      cin: null,
      birthDate: null,
      rne: 'B0123456789',
      documents: [{ kind: 'PATENTE_RNE', fileId: await uploadDocument(api, superAdmin) }],
    });
  });

  it('délégation d’un autre gouvernorat : 422 ACCOUNT_DELEGATION_MISMATCH', async () => {
    const body = await accountBody(api, branchA);
    const other = await api.prisma.delegation.findFirstOrThrow({
      where: { archivedAt: null, governorateId: { not: body.governorateId as string } },
    });
    const response = await create(superAdmin, branchA, { delegationId: other.id });
    expect(response.status).toBe(422);
    expect(response.body).toMatchObject({ code: 'ACCOUNT_DELEGATION_MISMATCH' });
  });

  it('agence inconnue : 422 BRANCH_NOT_FOUND', async () => {
    const response = await create(superAdmin, randomUUID());
    expect(response.status).toBe(422);
    expect(response.body).toMatchObject({ code: 'BRANCH_NOT_FOUND' });
  });

  it('n° 85 : un Commercial ne crée pas dans une agence hors de son périmètre (404)', async () => {
    const response = await create(commercialA, branchB);
    expect(response.status).toBe(404);
    const ok = await create(commercialA, branchA);
    expect(ok.status).toBe(201);
  });

  it('aucun CIN, téléphone ni e-mail dans l’audit (DAT §11)', async () => {
    const { account } = await createOk();
    const rows = await api.prisma.auditLog.findMany({
      where: { action: 'accounts.account.created', targetId: account.id },
    });
    expect(rows).toHaveLength(1);
    const text = JSON.stringify(rows);
    expect(text).not.toContain('01234567');
    expect(text).not.toContain(account.phone1);
    expect(text).not.toContain(account.email);
  });
});

describe('lecture (décision n° 85)', () => {
  it('un Commercial ne voit que les comptes de ses agences', async () => {
    const outside = await create(superAdmin, branchB);
    const outsideId = (outside.body.account as Account).id;
    const { account } = await createOk();

    const list = await call<{ items: { id: string }[] }>(api, 'GET', '/accounts?pageSize=100', {
      token: commercialA,
    });
    const ids = list.body.items.map((i) => i.id);
    expect(ids).toContain(account.id);
    expect(ids).not.toContain(outsideId);
    expect((await call(api, 'GET', `/accounts/${outsideId}`, { token: commercialA })).status).toBe(
      404,
    );

    const all = await call<{ items: { id: string }[] }>(api, 'GET', '/accounts?pageSize=100', {
      token: directeur,
    });
    expect(all.body.items.map((i) => i.id)).toContain(outsideId);
  });

  it('Décision 96 : pagination numérotée avec le total', async () => {
    type Page = { items: { id: string }[]; page: number; pageSize: number; total: number };
    const get = (query: string) =>
      call<Page>(api, 'GET', `/accounts?${query}`, { token: superAdmin });
    const existing = (await get('pageSize=100')).body.total;
    for (let i = existing; i < 27; i++) await createOk();

    const all = await get('pageSize=100');
    const ids = all.body.items.map((i) => i.id);
    expect(all.body.total).toBe(ids.length);
    expect(ids.length).toBeGreaterThanOrEqual(27);

    // 25 lignes par défaut, page 1
    const defaults = await get('');
    expect(defaults.body).toMatchObject({ page: 1, pageSize: 25, total: all.body.total });

    const first = await get('page=1&pageSize=25');
    expect(first.body.items.map((i) => i.id)).toEqual(ids.slice(0, 25));
    const second = await get('page=2&pageSize=25');
    expect(second.body).toMatchObject({ page: 2, pageSize: 25, total: all.body.total });
    expect(second.body.items.map((i) => i.id)).toEqual(ids.slice(25, 50));

    // Au-delà de la dernière page : rien, mais le total reste juste
    const beyond = await get('page=999');
    expect(beyond.body.items).toEqual([]);
    expect(beyond.body.total).toBe(all.body.total);

    // Taille hors liste ou ancien curseur : 400
    expect((await get('pageSize=7')).status).toBe(400);
    expect((await get('pageSize=10')).status).toBe(400);
    expect((await get('limit=10')).status).toBe(400);
  });
});

describe('modification', () => {
  it('nouvel e-mail : identifiant de connexion du propriétaire changé aussi', async () => {
    const { account, password } = await createOk();
    const email = freshIdentifiers().email;
    const response = await call<Account>(api, 'PATCH', `/accounts/${account.id}`, {
      token: commercialA,
      body: { version: account.version, email, note: 'Client fidèle' },
    });
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ email, note: 'Client fidèle' });
    expect((await portalLogin(email, password!)).status).toBe(200);
    const audit = await api.prisma.auditLog.findFirstOrThrow({
      where: { action: 'accounts.account.updated', targetId: account.id },
    });
    expect(JSON.stringify(audit)).not.toContain(email);
  });

  it('version périmée : 409 VERSION_CONFLICT', async () => {
    const { account } = await createOk();
    const response = await call(api, 'PATCH', `/accounts/${account.id}`, {
      token: commercialA,
      body: { version: account.version + 5, note: 'x' },
    });
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ code: 'VERSION_CONFLICT' });
  });

  it('n° 87 : l’adresse de ramassage est remplacée (une seule)', async () => {
    const { account } = await createOk();
    const response = await call<Account>(api, 'PUT', `/accounts/${account.id}/pickup-address`, {
      token: commercialA,
      body: {
        version: account.version,
        address: 'Zone industrielle',
        delegationId: account.pickupAddresses[0]!.delegationId,
      },
    });
    expect(response.status).toBe(200);
    expect(response.body.pickupAddresses).toEqual([
      expect.objectContaining({ address: 'Zone industrielle' }),
    ]);
    expect(response.body.version).toBe(account.version + 1);
  });

  it('n° 70 : nouveaux accès copiés, l’ancien mot de passe ne vaut plus', async () => {
    const { account, password } = await createOk();
    const response = await call<{ password: string }>(
      api,
      'POST',
      `/accounts/${account.id}/credentials`,
      { token: commercialA, body: { delivery: 'COPY' } },
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect((await portalLogin(account.email, password!)).status).toBe(401);
    expect((await portalLogin(account.email, response.body.password)).status).toBe(200);
  });
});

describe('statut et suppression (décisions n° 67 et 79, droit APPROVE)', () => {
  it('désactivé : le propriétaire ne se connecte plus ; réactivé : de nouveau', async () => {
    const { account, password } = await createOk();
    expect(
      (
        await call(api, 'POST', `/accounts/${account.id}/disable`, {
          token: commercialA,
          body: { version: account.version },
        })
      ).status,
    ).toBe(403);
    const disabled = await call<Account>(api, 'POST', `/accounts/${account.id}/disable`, {
      token: directeur,
      body: { version: account.version },
    });
    expect(disabled.body.status).toBe('DISABLED');
    expect((await portalLogin(account.email, password!)).status).toBe(401);

    const enabled = await call<Account>(api, 'POST', `/accounts/${account.id}/enable`, {
      token: directeur,
      body: { version: disabled.body.version },
    });
    expect(enabled.body.status).toBe('ACTIVE');
    expect((await portalLogin(account.email, password!)).status).toBe(200);
  });

  it('supprimé : absent des lectures, e-mail et téléphone libérés', async () => {
    const { account } = await createOk();
    const response = await call(
      api,
      'DELETE',
      `/accounts/${account.id}?version=${account.version}`,
      { token: directeur },
    );
    expect(response.status).toBe(204);
    expect((await call(api, 'GET', `/accounts/${account.id}`, { token: superAdmin })).status).toBe(
      404,
    );
    const row = await api.prisma.account.findUniqueOrThrow({ where: { id: account.id } });
    expect(row.deletedAt).not.toBeNull();
    await createOk({ email: account.email, phone1: account.phone1 });
  });
});

describe('n° 68 : suppression d’une agence', () => {
  it('refusée tant qu’un compte client y est rattaché', async () => {
    const branch = await createBranch(api, 'T_ACCOUNTS_GUARD');
    const created = await create(superAdmin, branch);
    expect(created.status).toBe(201);
    const { version } = await api.prisma.branch.findUniqueOrThrow({ where: { id: branch } });
    const response = await call(api, 'DELETE', `/branches/${branch}?version=${version}`, {
      token: superAdmin,
    });
    expect(response.status).toBe(422);
    expect(response.body).toMatchObject({
      code: 'BRANCH_IN_USE',
      errors: [expect.objectContaining({ code: 'BRANCH_HAS_CLIENT_ACCOUNTS' })],
    });
  });
});

describe('n° 88 et 89 : images des pièces légales', () => {
  it('envoi : image réencodée, type lu dans les octets', async () => {
    const response = await call<{ fileId: string; mime: string; size: number }>(
      api,
      'POST',
      '/accounts/files',
      { token: commercialA, body: fileForm(await testImage(), 'application/pdf', 'faux.pdf') },
    );
    expect(response.status).toBe(201);
    expect(response.body.mime).toBe('image/png');
    const row = await api.prisma.file.findUniqueOrThrow({ where: { id: response.body.fileId } });
    expect(row).toMatchObject({ purpose: 'ACCOUNT_DOCUMENT', linkedId: null, mime: 'image/png' });
  });

  it('envoi : faux fichier refusé (415), sans fichier refusé (400)', async () => {
    const fake = await call(api, 'POST', '/accounts/files', {
      token: commercialA,
      body: fileForm(Buffer.from('pas une image'), 'image/png'),
    });
    expect(fake.status).toBe(415);
    expect(fake.body).toMatchObject({ code: 'FILE_TYPE_NOT_ALLOWED' });
    const empty = await call(api, 'POST', '/accounts/files', {
      token: commercialA,
      body: new FormData(),
    });
    expect(empty.status).toBe(400);
  });

  it('création sans image de CIN refusée pour une personne physique', async () => {
    const response = await create(superAdmin, branchA, {
      documents: [{ kind: 'PATENTE_RNE', fileId: await uploadDocument(api, superAdmin) }],
    });
    expect(response.status).toBe(422);
    expect(response.body).toMatchObject({
      code: 'ACCOUNT_DOCUMENT_REQUIRED',
      errors: [expect.objectContaining({ path: 'documents.CIN' })],
    });
  });

  it('fichier d’un autre utilisateur ou déjà rattaché refusé (422 FILE_NOT_FOUND)', async () => {
    const othersFile = await uploadDocument(api, directeur);
    const foreign = await create(superAdmin, branchA, {
      documents: [{ kind: 'CIN', fileId: othersFile }],
    });
    expect(foreign.status).toBe(422);
    expect(foreign.body).toMatchObject({
      code: 'FILE_NOT_FOUND',
      errors: [expect.objectContaining({ path: 'documents.0.fileId' })],
    });

    const { account } = await createOk();
    const used = await api.prisma.file.findFirstOrThrow({ where: { linkedId: account.id } });
    const again = await create(superAdmin, branchA, {
      documents: [{ kind: 'CIN', fileId: used.id }],
    });
    expect(again.status).toBe(422);
    expect(again.body).toMatchObject({ code: 'FILE_NOT_FOUND' });
  });

  it('la fiche liste les images ; le contenu se télécharge, hors périmètre 404', async () => {
    const { account } = await createOk();
    expect(account.documents).toEqual([
      expect.objectContaining({ kind: 'CIN', mime: 'image/png' }),
    ]);
    const path = `/accounts/${account.id}/documents/${account.documents[0]!.id}/content`;
    const response = await fetch(`${api.url}${path}`, {
      headers: { authorization: `Bearer ${commercialA}` },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/png');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('cache-control')).toBe('no-store');
    const bytes = Buffer.from(await response.arrayBuffer());
    expect(bytes.subarray(1, 4).toString()).toBe('PNG');

    const outside = await create(superAdmin, branchB);
    const other = outside.body.account as Account;
    const hidden = await call(
      api,
      'GET',
      `/accounts/${other.id}/documents/${other.documents[0]!.id}/content`,
      { token: commercialA },
    );
    expect(hidden.status).toBe(404);
  });

  it('ajout puis retrait ; la dernière image exigée ne se retire pas', async () => {
    const { account } = await createOk();
    const added = await call<Account>(api, 'POST', `/accounts/${account.id}/documents`, {
      token: commercialA,
      body: {
        version: account.version,
        documents: [{ kind: 'CIN', fileId: await uploadDocument(api, commercialA) }],
      },
    });
    expect(added.status).toBe(200);
    expect(added.body.documents).toHaveLength(2);

    const [first, second] = added.body.documents;
    const removed = await call(
      api,
      'DELETE',
      `/accounts/${account.id}/documents/${first!.id}?version=${added.body.version}`,
      { token: commercialA },
    );
    expect(removed.status).toBe(204);

    const last = await call(
      api,
      'DELETE',
      `/accounts/${account.id}/documents/${second!.id}?version=${added.body.version + 1}`,
      { token: commercialA },
    );
    expect(last.status).toBe(422);
    expect(last.body).toMatchObject({ code: 'ACCOUNT_DOCUMENT_REQUIRED' });

    const audit = await api.prisma.auditLog.findMany({
      where: { targetId: account.id, action: { startsWith: 'accounts.document.' } },
    });
    expect(audit.map((a) => a.action).sort()).toEqual([
      'accounts.document.added',
      'accounts.document.removed',
    ]);
  });

  it('n° 88 : plus de 5 images d’une catégorie refusées', async () => {
    const documents = [];
    for (let i = 0; i < 6; i++) {
      documents.push({ kind: 'CIN', fileId: await uploadDocument(api, superAdmin) });
    }
    const response = await create(superAdmin, branchA, { documents });
    expect(response.status).toBe(422);
    expect(response.body).toMatchObject({ code: 'ACCOUNT_DOCUMENT_LIMIT' });
  });

  it('changer de type fiscal demande d’abord les images du nouveau type', async () => {
    const { account } = await createOk();
    const response = await call(api, 'PATCH', `/accounts/${account.id}`, {
      token: commercialA,
      body: { version: account.version, fiscalType: 'COMPANY', rne: 'B0123456789' },
    });
    expect(response.status).toBe(422);
    expect(response.body).toMatchObject({
      code: 'ACCOUNT_DOCUMENT_REQUIRED',
      errors: [expect.objectContaining({ path: 'documents.PATENTE_RNE' })],
    });
  });
});

/** RIB valide : 18 chiffres suivis de la clé (décision n° 91) */
function ribWithKey(base: string): string {
  return base + (97n - ((BigInt(base) * 100n) % 97n)).toString().padStart(2, '0');
}

describe('DS-07 §3.1 et n° 97 : nombre de livraisons du Pack Prépayé', () => {
  it('DS-07 §3.1 Pack Prépayé sans nombre de livraisons : 422, puis lu sur la fiche', async () => {
    const missing = await create(superAdmin, branchA, { billingMode: 'PREPAID' });
    expect(missing.status).toBe(422);
    expect(missing.body).toMatchObject({
      code: 'ACCOUNT_PREPAID_BALANCE_REQUIRED',
      errors: [expect.objectContaining({ path: 'prepaidBalance' })],
    });

    const tooBig = await create(superAdmin, branchA, {
      billingMode: 'PREPAID',
      prepaidBalance: 100_001,
    });
    expect(tooBig.status).toBe(400);

    const { account } = await createOk({ billingMode: 'PREPAID', prepaidBalance: 100 });
    expect(account).toMatchObject({ billingMode: 'PREPAID', prepaidBalance: 100 });
  });

  it('DS-07 §3.1 hors Pack Prépayé : le nombre est ignoré, puis vidé au changement de mode', async () => {
    const { account: direct } = await createOk({ billingMode: 'DIRECT', prepaidBalance: 50 });
    expect(direct.prepaidBalance).toBeNull();

    const { account } = await createOk({ billingMode: 'PREPAID', prepaidBalance: 200 });
    const monthly = await call<Account>(api, 'PATCH', `/accounts/${account.id}`, {
      token: commercialA,
      body: { version: account.version, billingMode: 'MONTHLY' },
    });
    expect(monthly.status).toBe(200);
    expect(monthly.body).toMatchObject({ billingMode: 'MONTHLY', prepaidBalance: null });
  });

  it('DS-07 §3.1 passage en Pack Prépayé par PATCH : nombre exigé, puis modifiable', async () => {
    const { account } = await createOk();
    const missing = await call(api, 'PATCH', `/accounts/${account.id}`, {
      token: commercialA,
      body: { version: account.version, billingMode: 'PREPAID' },
    });
    expect(missing.status).toBe(422);
    expect(missing.body).toMatchObject({ code: 'ACCOUNT_PREPAID_BALANCE_REQUIRED' });

    const prepaid = await call<Account>(api, 'PATCH', `/accounts/${account.id}`, {
      token: commercialA,
      body: { version: account.version, billingMode: 'PREPAID', prepaidBalance: 50 },
    });
    expect(prepaid.status).toBe(200);
    const more = await call<Account>(api, 'PATCH', `/accounts/${account.id}`, {
      token: commercialA,
      body: { version: prepaid.body.version, prepaidBalance: 150 },
    });
    expect(more.status).toBe(200);
    expect(more.body.prepaidBalance).toBe(150);
  });
});

describe('n° 91 : RIB du compte client', () => {
  const RIB = ribWithKey('080080000123456789');

  /** Pièces d'un compte en virement : CIN et RIB */
  async function transferDocuments(token: string) {
    return [
      { kind: 'CIN', fileId: await uploadDocument(api, token) },
      { kind: 'RIB', fileId: await uploadDocument(api, token) },
    ];
  }

  it('virement sans RIB refusé, clé fausse refusée, sans pièce RIB refusé', async () => {
    const missing = await create(superAdmin, branchA, {
      payoutMethod: 'BANK_TRANSFER',
      documents: await transferDocuments(superAdmin),
    });
    expect(missing.status).toBe(422);
    expect(missing.body).toMatchObject({
      code: 'ACCOUNT_RIB_REQUIRED',
      errors: [expect.objectContaining({ path: 'rib' })],
    });

    const wrongKey = await create(superAdmin, branchA, {
      payoutMethod: 'BANK_TRANSFER',
      rib: `${RIB.slice(0, 18)}${RIB.slice(18) === '00' ? '01' : '00'}`,
      documents: await transferDocuments(superAdmin),
    });
    expect(wrongKey.status).toBe(422);
    expect(wrongKey.body).toMatchObject({ code: 'ACCOUNT_RIB_INVALID' });

    const noImage = await create(superAdmin, branchA, { payoutMethod: 'BANK_TRANSFER', rib: RIB });
    expect(noImage.status).toBe(422);
    expect(noImage.body).toMatchObject({
      code: 'ACCOUNT_DOCUMENT_REQUIRED',
      errors: [expect.objectContaining({ path: 'documents.RIB' })],
    });
  });

  it('virement avec RIB et pièce : RIB lu sur la fiche, absent de l’audit ; la dernière pièce RIB reste', async () => {
    const { account } = await createOk({
      payoutMethod: 'BANK_TRANSFER',
      rib: RIB,
      documents: await transferDocuments(superAdmin),
    });
    expect(account.rib).toBe(RIB);
    expect(account.documents.map((d) => d.kind).sort()).toEqual(['CIN', 'RIB']);

    const rib = account.documents.find((d) => d.kind === 'RIB')!;
    const removed = await call(
      api,
      'DELETE',
      `/accounts/${account.id}/documents/${rib.id}?version=${account.version}`,
      { token: commercialA },
    );
    expect(removed.status).toBe(422);
    expect(removed.body).toMatchObject({
      code: 'ACCOUNT_DOCUMENT_REQUIRED',
      errors: [expect.objectContaining({ path: 'documents.RIB' })],
    });

    // Édition (Commercial) : nouveau RIB, l'audit garde le nom du champ sans la valeur
    const other = ribWithKey('100200000987654321');
    const updated = await call<Account>(api, 'PATCH', `/accounts/${account.id}`, {
      token: commercialA,
      body: { version: account.version, rib: other },
    });
    expect(updated.status).toBe(200);
    expect(updated.body.rib).toBe(other);
    const audit = JSON.stringify(
      await api.prisma.auditLog.findMany({ where: { targetId: account.id } }),
    );
    expect(audit).toContain('"rib"');
    expect(audit).not.toContain(RIB);
    expect(audit).not.toContain(other);
  });

  it('passer en espèces vide le RIB ; repasser en virement demande RIB et pièce RIB', async () => {
    const { account } = await createOk({
      payoutMethod: 'BANK_TRANSFER',
      rib: RIB,
      documents: await transferDocuments(superAdmin),
    });
    const cash = await call<Account>(api, 'PATCH', `/accounts/${account.id}`, {
      token: commercialA,
      body: { version: account.version, payoutMethod: 'CASH' },
    });
    expect(cash.status).toBe(200);
    expect(cash.body).toMatchObject({ payoutMethod: 'CASH', rib: null });
    expect(cash.body.documents.some((d) => d.kind === 'RIB')).toBe(true);

    const back = await call(api, 'PATCH', `/accounts/${account.id}`, {
      token: commercialA,
      body: { version: cash.body.version, payoutMethod: 'BANK_TRANSFER' },
    });
    expect(back.status).toBe(422);
    expect(back.body).toMatchObject({ code: 'ACCOUNT_RIB_REQUIRED' });

    // Un compte en espèces sans pièce RIB ne passe pas en virement
    const { account: plain } = await createOk();
    const noImage = await call(api, 'PATCH', `/accounts/${plain.id}`, {
      token: commercialA,
      body: { version: plain.version, payoutMethod: 'BANK_TRANSFER', rib: RIB },
    });
    expect(noImage.status).toBe(422);
    expect(noImage.body).toMatchObject({
      code: 'ACCOUNT_DOCUMENT_REQUIRED',
      errors: [expect.objectContaining({ path: 'documents.RIB' })],
    });
  });

  it('RIB qui n’est pas fait de 20 chiffres : 400', async () => {
    const response = await create(superAdmin, branchA, {
      payoutMethod: 'BANK_TRANSFER',
      rib: '1234',
      documents: await transferDocuments(superAdmin),
    });
    expect(response.status).toBe(400);
  });
});

describe('n° 92 : valeurs proposées à la création et réseaux en liste', () => {
  // `resetData` vide les agences : l'agence par défaut du paramètre est recréée ici
  beforeAll(async () => {
    await createBranch(api, 'SOUSSE');
  });

  it('GET /accounts/defaults : Sousse si elle est dans le périmètre, 8 DT, 3 DT, +3 DT et +6 DT', async () => {
    const global = await call(api, 'GET', '/accounts/defaults', { token: superAdmin });
    expect(global.status).toBe(200);
    expect(global.body).toEqual({
      branchCode: 'SOUSSE',
      deliveryCostMillimes: 8000,
      returnCostMillimes: 3000,
      mediumSupplementMillimes: 3000,
      largeSupplementMillimes: 6000,
    });

    // Le Commercial de l'agence A ne voit pas Sousse : aucune agence proposée
    const commercial = await call(api, 'GET', '/accounts/defaults', { token: commercialA });
    expect(commercial.body).toMatchObject({ branchCode: null, deliveryCostMillimes: 8000 });
  });

  it('réseau choisi dans la liste ; un nom libre est refusé', async () => {
    const { account } = await createOk({
      socialLinks: [{ network: 'INSTAGRAM', url: 'https://instagram.com/boutique' }],
    });
    expect(account.socialLinks).toEqual([
      { network: 'INSTAGRAM', url: 'https://instagram.com/boutique' },
    ]);

    const free = await create(superAdmin, branchA, {
      socialLinks: [{ network: 'Insta', url: 'https://instagram.com/boutique' }],
    });
    expect(free.status).toBe(400);
  });
});

describe('n° 99 : suppléments de taille Moyen et Grand du compte', () => {
  it('création : suppléments enregistrés et relus ; plus de taille par défaut', async () => {
    const { account } = await createOk({
      mediumSupplementMillimes: 2500,
      largeSupplementMillimes: 5000,
    });
    expect(account).toMatchObject({
      mediumSupplementMillimes: 2500,
      largeSupplementMillimes: 5000,
    });
    expect(account).not.toHaveProperty('defaultParcelSize');
    const read = await call<Account>(api, 'GET', `/accounts/${account.id}`, { token: commercialA });
    expect(read.body).toMatchObject({
      mediumSupplementMillimes: 2500,
      largeSupplementMillimes: 5000,
    });
  });

  it('suppléments obligatoires, entiers et positifs ; taille par défaut refusée', async () => {
    const missing = await create(superAdmin, branchA, {
      salesRepId: commercialAId,
      mediumSupplementMillimes: undefined,
    });
    expect(missing.status).toBe(400);
    for (const value of [-1, 2.5]) {
      const wrong = await create(superAdmin, branchA, {
        salesRepId: commercialAId,
        largeSupplementMillimes: value,
      });
      expect(wrong.status).toBe(400);
    }
    const size = await create(superAdmin, branchA, {
      salesRepId: commercialAId,
      defaultParcelSize: 'M',
    });
    expect(size.status).toBe(400);
  });

  it('modification : suppléments changés, valeurs gardées dans l’audit', async () => {
    const { account } = await createOk();
    const response = await call<Account>(api, 'PATCH', `/accounts/${account.id}`, {
      token: commercialA,
      body: { version: account.version, mediumSupplementMillimes: 4000 },
    });
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      mediumSupplementMillimes: 4000,
      largeSupplementMillimes: 6000,
    });
    const audit = await api.prisma.auditLog.findFirstOrThrow({
      where: { action: 'accounts.account.updated', targetId: account.id },
    });
    expect(audit).toMatchObject({
      before: { mediumSupplementMillimes: 3000 },
      after: { mediumSupplementMillimes: 4000 },
    });
  });
});

describe('n° 93 : commercial responsable et portefeuille du Commercial', () => {
  let otherCommercialId: string;
  let otherCommercial: string;
  let commercialBId: string;

  beforeAll(async () => {
    otherCommercialId = (
      await createUser(api, { roles: ['COMMERCIAL'], scope: { branchIds: [branchA] } })
    ).id;
    otherCommercial = await tokenFor(otherCommercialId);
    commercialBId = (
      await createUser(api, { roles: ['COMMERCIAL'], scope: { branchIds: [branchB] } })
    ).id;
  });

  it('le Commercial qui crée en est responsable ; un autre Commercial de l’agence ne le voit pas', async () => {
    const created = await create(commercialA, branchA);
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const account = created.body.account as Account;
    expect(account.salesRep).toMatchObject({ id: commercialAId });
    expect(account.salesRep?.name).toEqual(expect.any(String));

    expect(
      (await call(api, 'GET', `/accounts/${account.id}`, { token: otherCommercial })).status,
    ).toBe(404);
    const list = await call<{ items: { id: string }[] }>(api, 'GET', '/accounts?pageSize=100', {
      token: otherCommercial,
    });
    expect(list.body.items.map((i) => i.id)).not.toContain(account.id);
  });

  it('un Commercial ne désigne pas un autre responsable (403)', async () => {
    const created = await create(commercialA, branchA, { salesRepId: otherCommercialId });
    expect(created.status).toBe(403);
    expect(created.body).toMatchObject({ code: 'ACCOUNT_SALES_REP_FORBIDDEN' });
  });

  it('avec Validation, le responsable est obligatoire et doit couvrir l’agence du compte', async () => {
    const missing = await create(superAdmin, branchA, { salesRepId: undefined });
    expect(missing.status).toBe(422);
    expect(missing.body).toMatchObject({
      code: 'ACCOUNT_SALES_REP_REQUIRED',
      errors: [expect.objectContaining({ path: 'salesRepId' })],
    });

    const outside = await create(superAdmin, branchA, { salesRepId: commercialBId });
    expect(outside.status).toBe(422);
    expect(outside.body).toMatchObject({ code: 'ACCOUNT_SALES_REP_NOT_ELIGIBLE' });

    // Un membre du personnel sans le droit « Comptes clients » n'est pas un commercial
    const chef = await createUser(api, { roles: ['CHEF_DEPOT'], scope: { branchIds: [branchA] } });
    const noRight = await create(superAdmin, branchA, { salesRepId: chef.id });
    expect(noRight.body).toMatchObject({ code: 'ACCOUNT_SALES_REP_NOT_ELIGIBLE' });
  });

  it('le Directeur réattribue le compte ; le Commercial ne le peut pas ; audit', async () => {
    const { account } = await createOk();
    const refused = await call(api, 'PATCH', `/accounts/${account.id}`, {
      token: commercialA,
      body: { version: account.version, salesRepId: otherCommercialId },
    });
    expect(refused.status).toBe(403);

    const moved = await call<Account>(api, 'PATCH', `/accounts/${account.id}`, {
      token: directeur,
      body: { version: account.version, salesRepId: otherCommercialId },
    });
    expect(moved.status, JSON.stringify(moved.body)).toBe(200);
    expect(moved.body.salesRep).toMatchObject({ id: otherCommercialId });
    expect((await call(api, 'GET', `/accounts/${account.id}`, { token: commercialA })).status).toBe(
      404,
    );
    expect(
      (await call(api, 'GET', `/accounts/${account.id}`, { token: otherCommercial })).status,
    ).toBe(200);

    const audit = await api.prisma.auditLog.findFirstOrThrow({
      where: { action: 'accounts.account.updated', targetId: account.id },
      orderBy: { at: 'desc' },
    });
    expect(audit.before).toMatchObject({ salesRepId: commercialAId });
    expect(audit.after).toMatchObject({ changed: ['salesRepId'], salesRepId: otherCommercialId });
  });

  it('filtres par commercial et sans commercial ; un Commercial n’obtient que ses comptes', async () => {
    const { account: mine } = await createOk();
    const { account: orphan } = await createOk();
    await api.prisma.account.update({ where: { id: orphan.id }, data: { salesRepId: null } });

    const byRep = await call<{ items: { id: string; salesRep: unknown }[] }>(
      api,
      'GET',
      `/accounts?pageSize=100&salesRepId=${commercialAId}`,
      { token: directeur },
    );
    expect(byRep.body.items.map((i) => i.id)).toContain(mine.id);
    expect(byRep.body.items.map((i) => i.id)).not.toContain(orphan.id);

    const none = await call<{ items: { id: string; salesRep: unknown }[] }>(
      api,
      'GET',
      '/accounts?pageSize=100&salesRepId=none',
      { token: directeur },
    );
    expect(none.body.items.map((i) => i.id)).toContain(orphan.id);
    expect(none.body.items.every((i) => i.salesRep === null)).toBe(true);

    // Sans responsable : invisible pour le Commercial
    expect((await call(api, 'GET', `/accounts/${orphan.id}`, { token: commercialA })).status).toBe(
      404,
    );
    const asCommercial = await call<{ items: unknown[] }>(
      api,
      'GET',
      `/accounts?salesRepId=${otherCommercialId}`,
      { token: commercialA },
    );
    expect(asCommercial.body.items).toEqual([]);
  });

  it('recherche q : aussi par nom du commercial responsable, sans sortir du portefeuille', async () => {
    const name = `Karim Zarzis ${commercialAId.slice(0, 8)}`;
    await api.prisma.user.update({ where: { id: commercialAId }, data: { displayName: name } });
    const { account } = await createOk();
    const search = (token: string, q: string) =>
      call<{ items: { id: string }[] }>(
        api,
        'GET',
        `/accounts?pageSize=100&q=${encodeURIComponent(q)}`,
        { token },
      );

    // Partie du nom, sans tenir compte des majuscules
    const found = await search(directeur, name.slice(6).toUpperCase());
    expect(found.body.items.map((i) => i.id)).toContain(account.id);
    expect((await search(commercialA, name)).body.items.map((i) => i.id)).toContain(account.id);
    // Décision n° 93 : un autre Commercial ne voit pas le compte en cherchant le nom de A
    expect((await search(otherCommercial, name)).body.items).toEqual([]);
    expect((await search(directeur, 'Aucun commercial ne porte ce nom')).body.items).toEqual([]);
  });

  it('GET /accounts/sales-reps : tous avec Validation, soi-même pour un Commercial', async () => {
    const all = await call<{ id: string; branchIds: string[] }[]>(
      api,
      'GET',
      '/accounts/sales-reps',
      {
        token: directeur,
      },
    );
    const ids = all.body.map((rep) => rep.id);
    expect(ids).toEqual(expect.arrayContaining([commercialAId, otherCommercialId, commercialBId]));

    const own = await call<{ id: string }[]>(api, 'GET', '/accounts/sales-reps', {
      token: commercialA,
    });
    expect(own.body.map((rep) => rep.id)).toEqual([commercialAId]);
  });
});

describe('Décision 98 : e-mail facultatif sur le compte client', () => {
  /** Corps de création sans le champ `email` */
  async function bodyWithoutEmail(overrides: Record<string, unknown> = {}) {
    const body = await accountBody(
      api,
      branchA,
      { salesRepId: commercialAId, ...overrides },
      superAdmin,
    );
    delete body.email;
    return body;
  }

  it('Décision 98 : création sans e-mail, accès copiés, connexion par le téléphone 1', async () => {
    const body = await bodyWithoutEmail();
    const response = await call<{ account: Account & { email: string | null }; password: string }>(
      api,
      'POST',
      '/accounts',
      { token: superAdmin, body },
    );
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    const { account, password } = response.body;
    expect(account.email).toBeNull();
    const owner = await api.prisma.user.findFirstOrThrow({
      where: { phone: body.phone1 as string },
    });
    expect(owner.email).toBeNull();
    expect(owner.audience).toBe('MERCHANT');
    expect((await portalLogin(body.phone1 as string, password)).status).toBe(200);
    const audit = await api.prisma.auditLog.findFirstOrThrow({
      where: { action: 'identity.user.created', targetId: owner.id },
    });
    expect(audit.after).toMatchObject({ hasEmail: false, hasPhone: true });
  });

  it('Décision 98 : e-mail vide (null) accepté comme absent', async () => {
    const { account } = await createOk({ email: null });
    expect(account.email).toBeNull();
  });

  it('Décision 98 : accès par e-mail sans e-mail refusés (422), rien n’est créé', async () => {
    const body = await bodyWithoutEmail({ credentialsDelivery: 'EMAIL' });
    const response = await call(api, 'POST', '/accounts', { token: superAdmin, body });
    expect(response.status).toBe(422);
    expect(response.body).toMatchObject({ code: 'CREDENTIALS_EMAIL_MISSING' });
    expect(await api.prisma.account.count({ where: { phone1: body.phone1 as string } })).toBe(0);
    expect(await api.prisma.user.count({ where: { phone: body.phone1 as string } })).toBe(0);
    expect(api.mailbox.messages).toHaveLength(0);
  });

  it('Décision 98 : e-mail retiré par PATCH ; nouveaux accès par e-mail refusés, par copie permis', async () => {
    const { account } = await createOk();
    const patched = await call<Account & { email: string | null }>(
      api,
      'PATCH',
      `/accounts/${account.id}`,
      { token: commercialA, body: { version: account.version, email: null } },
    );
    expect(patched.status, JSON.stringify(patched.body)).toBe(200);
    expect(patched.body.email).toBeNull();
    const owner = await api.prisma.user.findFirstOrThrow({ where: { phone: account.phone1 } });
    expect(owner.email).toBeNull();

    const byEmail = await call(api, 'POST', `/accounts/${account.id}/credentials`, {
      token: commercialA,
      body: { delivery: 'EMAIL' },
    });
    expect(byEmail.status).toBe(422);
    expect(byEmail.body).toMatchObject({ code: 'CREDENTIALS_EMAIL_MISSING' });

    const copied = await call<{ password: string }>(
      api,
      'POST',
      `/accounts/${account.id}/credentials`,
      { token: commercialA, body: { delivery: 'COPY' } },
    );
    expect(copied.status).toBe(200);
    expect((await portalLogin(account.phone1, copied.body.password)).status).toBe(200);
  });

  it('Décision 98 : e-mail ajouté plus tard, il devient identifiant du propriétaire', async () => {
    const body = await bodyWithoutEmail();
    const created = await call<{ account: Account; password: string }>(api, 'POST', '/accounts', {
      token: superAdmin,
      body,
    });
    expect(created.status).toBe(201);
    const email = freshIdentifiers().email;
    const patched = await call<Account>(api, 'PATCH', `/accounts/${created.body.account.id}`, {
      token: commercialA,
      body: { version: created.body.account.version, email },
    });
    expect(patched.status).toBe(200);
    expect((await portalLogin(email, created.body.password)).status).toBe(200);
  });
});
