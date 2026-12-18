// Test d'intégration : demande les services de développement (`pnpm infra:up`).
// Sous-comptes (boutiques) des comptes Pro : DS-04 §10.1 et §3.1 ligne 9, DS-03 §1.1, DAT §8, §9,
// §10 ; décisions n° 67, 93, 104, 105 et 108 (personnel en lecture seule).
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

/** Routes du personnel : lecture seule (décision n° 108) */
const staffPath = (accountId: string, rest = '') => `/accounts/${accountId}/sub-accounts${rest}`;

/** Compte Pro neuf et la session de son gérant, seul à gérer les boutiques (décisions n° 104 et 108) */
async function proAccount(overrides: Record<string, unknown> = {}) {
  const { account, password } = await createAccount(overrides);
  return { account, password, owner: await ownerToken(account, password) };
}

async function shopCreate(token: string, businessName: string, logoFileId?: string | null) {
  return call<SubAccount>(api, 'POST', '/sub-accounts', {
    token,
    body: { businessName, ...(logoFileId !== undefined && { logoFileId }) },
  });
}

async function shopCreateOk(token: string, businessName: string, withLogo = false) {
  const logoFileId = withLogo ? await uploadImage(api, token, '/sub-accounts/files') : undefined;
  const response = await shopCreate(token, businessName, logoFileId);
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

describe('DS-04 §10.1, décisions n° 104 et 108 : le personnel lit les boutiques depuis la fiche du compte, sans les changer', () => {
  it('liste et logo des boutiques du compte ; aucune route d’écriture pour le personnel', async () => {
    const { account, owner } = await proAccount();
    const shop = await shopCreateOk(owner, 'Maison Amira', true);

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

    // Décision n° 108 : ni création, ni modification, ni suppression, ni envoi de logo
    const attempts = await Promise.all([
      call(api, 'POST', staffPath(account.id), { token: superAdmin, body: { businessName: 'X' } }),
      call(api, 'PATCH', staffPath(account.id, `/${shop.id}`), {
        token: superAdmin,
        body: { version: shop.version, businessName: 'Renommée' },
      }),
      call(api, 'DELETE', staffPath(account.id, `/${shop.id}?version=${shop.version}`), {
        token: superAdmin,
      }),
      call(api, 'POST', '/accounts/sub-account-files', {
        token: superAdmin,
        body: fileForm(await testImage()),
      }),
    ]);
    for (const attempt of attempts) expect(attempt.status).toBe(404);
    // Ni par les routes du portail : elles demandent la fonction `pro.shops` du gérant (Commercial :
    // 403), et le Super Admin, qui détient tous les droits, n'a aucun compte client dans son périmètre
    const byCommercial = await shopCreate(commercialA, 'Par le commercial');
    expect(byCommercial.status).toBe(403);
    expect(byCommercial.body).toMatchObject({ code: 'PERMISSION_DENIED' });
    const bySuperAdmin = await shopCreate(superAdmin, 'Par le personnel');
    expect(bySuperAdmin.status).toBe(404);
    expect(bySuperAdmin.body).toMatchObject({ code: 'ACCOUNT_NOT_FOUND' });
    expect(await api.prisma.subAccount.count({ where: { accountId: account.id } })).toBe(1);
  });

  it('décision n° 93 : compte hors portefeuille introuvable ; compte supprimé : ses boutiques aussi', async () => {
    const { account, owner } = await proAccount();
    const shop = await shopCreateOk(owner, 'Hors portefeuille', true);
    expect((await call(api, 'GET', staffPath(account.id), { token: commercialB })).status).toBe(
      404,
    );
    expect(
      (await call(api, 'GET', staffPath(account.id, `/${shop.id}/logo`), { token: commercialB }))
        .status,
    ).toBe(404);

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
});

describe('DS-04 §10.1 : le gérant Pro gère ses boutiques depuis le portail, sans validation (décision n° 104)', () => {
  it('crée une boutique avec son logo, la liste, la modifie puis la supprime ; audit et événements', async () => {
    const { account, owner } = await proAccount();
    const logoFileId = await uploadImage(api, owner, '/sub-accounts/files');
    const created = await shopCreate(owner, '  Maison   Amira ', logoFileId);
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    expect(created.body).toMatchObject({
      accountId: account.id,
      businessName: 'Maison Amira',
      logo: { mime: 'image/png', size: expect.any(Number) },
      version: 1,
    });
    const shop = created.body;

    const list = await call<SubAccount[]>(api, 'GET', '/sub-accounts', { token: owner });
    expect(list.body.map((s) => s.id)).toEqual([shop.id]);
    const logo = await call(api, 'GET', `/sub-accounts/${shop.id}/logo`, { token: owner });
    expect(logo.status).toBe(200);
    expect(logo.headers.get('content-type')).toBe('image/png');

    // Nouveau nom et nouveau logo : l'ancien fichier est marqué supprimé (décision n° 67)
    const newLogo = await uploadImage(api, owner, '/sub-accounts/files', await testImage('red'));
    const renamed = await call<SubAccount>(api, 'PATCH', `/sub-accounts/${shop.id}`, {
      token: owner,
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
    const bare = await call<SubAccount>(api, 'PATCH', `/sub-accounts/${shop.id}`, {
      token: owner,
      body: { version: 2, logoFileId: null },
    });
    expect(bare.status).toBe(200);
    expect(bare.body.logo).toBeNull();
    expect(bare.body.version).toBe(3);
    expect((await call(api, 'GET', `/sub-accounts/${shop.id}/logo`, { token: owner })).status).toBe(
      404,
    );

    // Version périmée : 409
    const stale = await call(api, 'PATCH', `/sub-accounts/${shop.id}`, {
      token: owner,
      body: { version: 1, businessName: 'Autre' },
    });
    expect(stale.status).toBe(409);
    expect(stale.body).toMatchObject({ code: 'VERSION_CONFLICT' });

    // Une boutique d'un autre compte est introuvable
    const other = await proAccount();
    const foreign = await shopCreateOk(other.owner, 'Étrangère');
    expect(
      (
        await call(api, 'PATCH', `/sub-accounts/${foreign.id}`, {
          token: owner,
          body: { version: 1 },
        })
      ).status,
    ).toBe(404);

    // Suppression douce (décision n° 67)
    const deleted = await call(api, 'DELETE', `/sub-accounts/${shop.id}?version=3`, {
      token: owner,
    });
    expect(deleted.status).toBe(204);
    expect((await call<SubAccount[]>(api, 'GET', '/sub-accounts', { token: owner })).body).toEqual(
      [],
    );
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
    const { owner } = await proAccount();
    const first = await shopCreateOk(owner, 'Maison Amira');
    const duplicate = await shopCreate(owner, 'maison  AMIRA');
    expect(duplicate.status).toBe(409);
    expect(duplicate.body).toMatchObject({
      code: 'SUB_ACCOUNT_NAME_TAKEN',
      errors: [expect.objectContaining({ path: 'businessName', code: 'SUB_ACCOUNT_NAME_TAKEN' })],
    });
    const second = await shopCreateOk(owner, 'Maison Bis');
    const renamed = await call(api, 'PATCH', `/sub-accounts/${second.id}`, {
      token: owner,
      body: { version: second.version, businessName: 'MAISON AMIRA' },
    });
    expect(renamed.status).toBe(409);
    // Changer seulement la casse de son propre nom reste permis
    const recased = await call<SubAccount>(api, 'PATCH', `/sub-accounts/${first.id}`, {
      token: owner,
      body: { version: first.version, businessName: 'MAISON AMIRA' },
    });
    expect(recased.status).toBe(200);
    expect(recased.body.businessName).toBe('MAISON AMIRA');

    await call(api, 'DELETE', `/sub-accounts/${first.id}?version=${recased.body.version}`, {
      token: owner,
    });
    expect((await shopCreate(owner, 'Maison Amira')).status).toBe(201);
    // Un autre compte peut porter le même nom
    const other = await proAccount();
    expect((await shopCreate(other.owner, 'Maison Amira')).status).toBe(201);
  });

  it('décision n° 105 : compte repassé en Lite, boutiques lisibles mais gelées ; de retour en Pro, toujours là', async () => {
    const { account, password, owner } = await proAccount();
    const shop = await shopCreateOk(owner, 'Gelée');
    const lite = await call<Account>(api, 'PUT', `/accounts/${account.id}/offer`, {
      token: superAdmin,
      body: { offer: 'LITE', version: account.version },
    });
    expect(lite.status).toBe(200);

    // Le personnel voit toujours la boutique gelée
    const list = await call<SubAccount[]>(api, 'GET', staffPath(account.id), { token: superAdmin });
    expect(list.status).toBe(200);
    expect(list.body.map((s) => s.id)).toEqual([shop.id]);
    // Défense en profondeur : même un gérant Pro resté sur ce compte Lite ne change plus rien
    const stray = await tokenFor(
      (
        await createUser(api, {
          roles: ['PRO_GERANT'],
          audience: 'MERCHANT',
          scope: { accountIds: [account.id] },
        })
      ).id,
    );
    const refusals = await Promise.all([
      shopCreate(stray, 'Nouvelle'),
      call(api, 'PATCH', `/sub-accounts/${shop.id}`, {
        token: stray,
        body: { version: shop.version, businessName: 'Renommée' },
      }),
      call(api, 'DELETE', `/sub-accounts/${shop.id}?version=${shop.version}`, { token: stray }),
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
    const again = await ownerToken(account, password);
    expect(
      (
        await call(api, 'PATCH', `/sub-accounts/${shop.id}`, {
          token: again,
          body: { version: shop.version, businessName: 'Dégelée' },
        })
      ).status,
    ).toBe(200);
  });

  it('logo : fichier d’un autre auteur, déjà utilisé ou d’un autre usage refusé (422), PDF refusé (415), trop lourd (413)', async () => {
    const { owner } = await proAccount();
    const other = await proAccount();
    const byOther = await uploadImage(api, other.owner, '/sub-accounts/files');
    const foreign = await shopCreate(owner, 'Autre auteur', byOther);
    expect(foreign.status).toBe(422);
    expect(foreign.body).toMatchObject({
      code: 'FILE_NOT_FOUND',
      errors: [expect.objectContaining({ path: 'logoFileId' })],
    });
    const mine = await uploadImage(api, owner, '/sub-accounts/files');
    expect((await shopCreate(owner, 'Première', mine)).status).toBe(201);
    expect((await shopCreate(owner, 'Seconde', mine)).status).toBe(422);
    // Une image de pièce légale ne sert pas de logo (usage différent), même du même auteur
    const document = await uploadImage(api, superAdmin, '/accounts/files');
    const ownerId = (await call<{ id: string }>(api, 'GET', '/me', { token: owner })).body.id;
    await api.prisma.file.update({ where: { id: document }, data: { createdBy: ownerId } });
    expect((await shopCreate(owner, 'Pièce', document)).status).toBe(422);

    const pdf = await call(api, 'POST', '/sub-accounts/files', {
      token: owner,
      body: fileForm(Buffer.from('%PDF-1.4\n%%EOF\n'), 'application/pdf', 'logo.pdf'),
    });
    expect(pdf.status).toBe(415);
    expect(pdf.body).toMatchObject({ code: 'FILE_TYPE_NOT_ALLOWED' });

    await setSetting(api, 'accounts.logo_max_bytes', 50_000);
    const heavy = await call(api, 'POST', '/sub-accounts/files', {
      token: owner,
      body: fileForm(await heavyImage()),
    });
    expect(heavy.status).toBe(413);
    expect(heavy.body).toMatchObject({ code: 'FILE_TOO_LARGE' });
    await api.prisma.setting.deleteMany({ where: { key: 'accounts.logo_max_bytes' } });
    api.app.get(SettingsServiceRef).clear();
  });

  it('DAT §12 : la même clé anti-doublon ne crée qu’une boutique', async () => {
    const { account, owner } = await proAccount();
    const key = randomUUID();
    const send = () =>
      call<SubAccount>(api, 'POST', '/sub-accounts', {
        token: owner,
        body: { businessName: 'Unique' },
        headers: { 'Idempotency-Key': key },
      });
    const first = await send();
    const again = await send();
    expect(first.status).toBe(201);
    expect(again.status).toBe(201);
    expect(again.body.id).toBe(first.body.id);
    expect(again.headers.get('idempotent-replayed')).toBe('true');
    expect(await api.prisma.subAccount.count({ where: { accountId: account.id } })).toBe(1);
  });

  it('décision n° 105 : le gérant d’un compte repassé en Lite lit ses boutiques mais ne les change plus', async () => {
    const { account, password, owner } = await proAccount();
    const shop = await shopCreateOk(owner, 'Avant Lite');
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
    const { account, owner } = await proAccount();
    const shopA = await shopCreateOk(owner, 'Boutique A', true);
    const shopB = await shopCreateOk(owner, 'Boutique B');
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

  it('une boutique créée par le gérant arrive à ses écrans (salle du compte) et à celui du commercial', async () => {
    const { account, password } = await createAccount();
    const owner = await ownerToken(account, password);
    const ownerScreen = await connect(owner);
    const commercialScreen = await connect(commercialA);
    const ownerMessages: unknown[] = [];
    const commercialMessages: unknown[] = [];
    ownerScreen.on('accounts.sub_account.changed', (m: unknown) => ownerMessages.push(m));
    commercialScreen.on('accounts.sub_account.changed', (m: unknown) => commercialMessages.push(m));

    const shop = await shopCreateOk(owner, 'En direct');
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
