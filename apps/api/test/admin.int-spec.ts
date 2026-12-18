// Test d'intégration : demande les services de développement (`pnpm infra:up`).
// Décision n° 50 (AV-39) : administration des comptes, rôles et droits par `/admin`, DAT §8, §10.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PermissionLevel } from '../src/core/auth/permission-level.js';
import { TokenService } from '../src/core/auth/token.service.js';
import { seedReference } from '../src/cli/seed-reference.js';
import {
  call,
  createBranch,
  createUser,
  login,
  PASSWORD,
  resetData,
  restoreSystemRoles,
  startApi,
  type TestApi,
} from './helpers.js';

interface AdminUser {
  id: string;
  version: number;
  status: string;
  mfaEnabled: boolean;
  email: string | null;
  roles: { id: string; code: string | null }[];
  scopes: { scopeType: string; scopeId: string | null }[];
  permissions: Record<string, string>;
}

let api: TestApi;
let branchA: string;
let branchB: string;
let superAdmin: { id: string; token: string };

const email = () => `admin-${randomUUID()}@droppex.test`;

async function roleId(code: string): Promise<string> {
  return (await api.prisma.role.findUniqueOrThrow({ where: { code } })).id;
}

/** Jeton d'accès signé avec la version d'autorisation actuelle du compte. */
async function tokenFor(userId: string): Promise<string> {
  const user = await api.prisma.user.findUniqueOrThrow({ where: { id: userId } });
  return api.app
    .get(TokenService)
    .signAccess({ userId, sessionId: randomUUID(), authVersion: user.authVersion }, 600);
}

/** Rôle personnalisé posé en base, avec un code pour `createUser`. */
async function customRole(
  permissions: Record<string, PermissionLevel>,
  audience: 'STAFF' | 'DRIVER' = 'STAFF',
): Promise<{ id: string; code: string }> {
  const code = `T_${randomUUID().slice(0, 8).toUpperCase()}`;
  const role = await api.prisma.role.create({
    data: {
      code,
      name: `Rôle ${code}`,
      audience,
      permissions: {
        create: Object.entries(permissions).map(([featureKey, level]) => ({ featureKey, level })),
      },
    },
  });
  return { id: role.id, code };
}

/** Auteur au profil choisi : droits d'un rôle personnalisé et périmètre donné. */
async function actorWith(
  permissions: Record<string, PermissionLevel>,
  scope: { global?: boolean; branchIds?: string[] },
): Promise<{ id: string; token: string }> {
  const role = await customRole(permissions);
  const user = await createUser(api, { roles: [role.code], scope });
  return { id: user.id, token: await tokenFor(user.id) };
}

async function createViaApi(body: Record<string, unknown>, token = superAdmin.token) {
  return call<AdminUser & { code?: string; password?: string | null }>(
    api,
    'POST',
    '/admin/users',
    {
      token,
      body: {
        audience: 'STAFF',
        displayName: 'Nouveau compte',
        email: email(),
        credentialsDelivery: 'COPY',
        roleIds: [await roleId('MAGASINIER')],
        scopes: [{ scopeType: 'BRANCH', scopeId: branchA }],
        ...body,
      },
    },
  );
}

async function adminUser(id: string, token = superAdmin.token): Promise<AdminUser> {
  const response = await call<AdminUser>(api, 'GET', `/admin/users/${id}`, { token });
  expect(response.status).toBe(200);
  return response.body;
}

beforeAll(async () => {
  api = await startApi();
});

beforeEach(async () => {
  await resetData(api);
  await restoreSystemRoles(api);
  branchA = await createBranch(api, 'T_ADMIN_A');
  branchB = await createBranch(api, 'T_ADMIN_B');
  const user = await createUser(api, { roles: ['SUPER_ADMIN'], scope: { global: true } });
  superAdmin = { id: user.id, token: await tokenFor(user.id) };
});

afterAll(async () => {
  await restoreSystemRoles(api);
  await api.close();
});

describe('décision n° 50 : comptes', () => {
  it('crée un compte qui se connecte avec ses rôles et périmètres ; audit sans donnée personnelle', async () => {
    const address = email();
    const created = await createViaApi({ email: address.toUpperCase() });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    expect(created.body).toMatchObject({
      email: address,
      status: 'ACTIVE',
      mfaEnabled: false,
      roles: [{ code: 'MAGASINIER' }],
      scopes: [{ scopeType: 'BRANCH', scopeId: branchA }],
      permissions: { 'ops.dock': 'WRITE' },
    });

    // Décision n° 102 : mot de passe provisoire généré par le serveur, renvoyé une seule fois
    expect(created.body.password).toMatch(/^[a-z2-9]{8}$/);
    expect(created.headers.get('cache-control')).toBe('no-store');
    const signedIn = await call<{ accessToken: string }>(api, 'POST', '/auth/login', {
      body: { identifier: address, password: created.body.password },
    });
    expect(signedIn.status).toBe(200);
    const me = await call(api, 'GET', '/me', { token: signedIn.body.accessToken });
    expect(me.body).toMatchObject({ roles: [{ code: 'MAGASINIER' }] });

    const audit = await api.prisma.auditLog.findFirstOrThrow({
      where: { action: 'identity.user.created', targetId: created.body.id },
    });
    expect(audit.actorUserId).toBe(superAdmin.id);
    expect(JSON.stringify(audit.after)).not.toContain(address);
    expect(audit.after).toMatchObject({
      hasEmail: true,
      hasPhone: false,
      mfaEnabled: false,
      mfaProposed: false,
      credentialsDelivery: 'COPY',
    });
    expect(JSON.stringify(audit)).not.toContain(created.body.password!);
  });

  it('décision n° 102 : accès envoyés par e-mail à la création, sans mot de passe dans la réponse', async () => {
    const address = email();
    const created = await createViaApi({ email: address, credentialsDelivery: 'EMAIL' });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    expect(created.body.password).toBeNull();
    const message = api.mailbox.messages.findLast((m) => m.to === address);
    const password = message?.text.match(/^Mot de passe provisoire : (\S+)$/m)?.[1];
    expect(message?.text).toContain('/login');
    expect(password).toBeDefined();
    const signedIn = await call(api, 'POST', '/auth/login', {
      body: { identifier: address, password },
    });
    expect(signedIn.status).toBe(200);

    const phoneOnly = await createViaApi({
      email: undefined,
      phone: '22 987 654',
      credentialsDelivery: 'EMAIL',
    });
    expect(phoneOnly.status).toBe(422);
    expect(phoneOnly.body).toMatchObject({ code: 'CREDENTIALS_EMAIL_MISSING' });

    // Serveur e-mail en panne : rien n'est créé, l'adresse reste libre
    const failingAddress = email();
    api.mailbox.failing = true;
    const failed = await createViaApi({ email: failingAddress, credentialsDelivery: 'EMAIL' });
    api.mailbox.failing = false;
    expect(failed.status).toBe(503);
    expect(failed.body).toMatchObject({ code: 'CREDENTIALS_EMAIL_FAILED' });
    expect((await createViaApi({ email: failingAddress })).status).toBe(201);
  });

  it('décision n° 55 : 2FA activée à la création → code demandé', async () => {
    const address = email();
    const created = await createViaApi({ email: address, mfaEnabled: true });
    expect(created.body.mfaEnabled).toBe(true);
    const response = await call(api, 'POST', '/auth/login', {
      body: { identifier: address, password: created.body.password },
    });
    expect(response.body).toMatchObject({ status: 'MFA_REQUIRED', channel: 'email' });
  });

  it('décision n° 55 : sans choix, la 2FA suit la sensibilité des rôles ; un choix explicite l’emporte', async () => {
    const sensitive = await createViaApi({
      roleIds: [await roleId('FINANCE')],
      scopes: [{ scopeType: 'GLOBAL' }],
    });
    expect(sensitive.status, JSON.stringify(sensitive.body)).toBe(201);
    expect(sensitive.body.mfaEnabled).toBe(true);

    expect((await createViaApi({})).body.mfaEnabled).toBe(false);

    const optedOut = await createViaApi({
      roleIds: [await roleId('FINANCE')],
      scopes: [{ scopeType: 'GLOBAL' }],
      mfaEnabled: false,
    });
    expect(optedOut.body.mfaEnabled).toBe(false);
    const audit = await api.prisma.auditLog.findFirstOrThrow({
      where: { action: 'identity.user.created', targetId: optedOut.body.id },
    });
    expect(audit.after).toMatchObject({ mfaEnabled: false, mfaProposed: true });
  });

  it('décision n° 55 : changer les rôles d’un compte ne change pas sa 2FA', async () => {
    const created = await createViaApi({});
    const updated = await call<AdminUser>(api, 'PUT', `/admin/users/${created.body.id}/roles`, {
      token: superAdmin.token,
      // Finance est un rôle Global (décision n° 59) : périmètre changé avec les rôles
      body: {
        version: created.body.version,
        roleIds: [await roleId('FINANCE')],
        scopes: [{ scopeType: 'GLOBAL' }],
      },
    });
    expect(updated.status, JSON.stringify(updated.body)).toBe(200);
    expect(updated.body).toMatchObject({ mfaEnabled: false, roles: [{ code: 'FINANCE' }] });
  });

  it('refuse un identifiant déjà pris, un compte sans e-mail à double authentification, un mot de passe donné', async () => {
    const address = email();
    expect((await createViaApi({ email: address })).status).toBe(201);
    expect((await createViaApi({ email: address })).body).toMatchObject({
      code: 'USER_IDENTIFIER_TAKEN',
    });

    const phoneOnly = await createViaApi({
      email: undefined,
      phone: '22 123 456',
      mfaEnabled: true,
    });
    expect(phoneOnly.status).toBe(422);
    expect(phoneOnly.body).toMatchObject({ code: 'MFA_EMAIL_REQUIRED' });

    // Décision n° 102 : le mot de passe ne se donne plus à la création
    const given = await createViaApi({ password: 'Une phrase de passe 2026' });
    expect(given.status).toBe(400);

    const noIdentifier = await createViaApi({ email: undefined });
    expect(noIdentifier.status).toBe(400);
  });

  it('nomme le champ de l’identifiant déjà pris (e-mail, téléphone ou les deux), en création et en modification', async () => {
    const phone = () => `2${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}`;
    const takenEmail = email();
    const takenPhone = phone();
    const owner = await createViaApi({ email: takenEmail, phone: takenPhone });
    expect(owner.status, JSON.stringify(owner.body)).toBe(201);

    const phoneTaken = await createViaApi({ email: undefined, phone: takenPhone });
    expect(phoneTaken.status).toBe(409);
    expect(phoneTaken.body).toMatchObject({
      code: 'USER_IDENTIFIER_TAKEN',
      errors: [{ path: 'phone', code: 'USER_PHONE_TAKEN' }],
    });

    const emailTaken = await createViaApi({ email: takenEmail, phone: phone() });
    expect(emailTaken.body).toMatchObject({
      errors: [{ path: 'email', code: 'USER_EMAIL_TAKEN', message: expect.any(String) }],
    });
    expect((emailTaken.body as { errors?: unknown[] }).errors).toHaveLength(1);

    const bothTaken = await createViaApi({ email: takenEmail, phone: takenPhone });
    expect(bothTaken.body).toMatchObject({
      errors: [
        { path: 'email', code: 'USER_EMAIL_TAKEN' },
        { path: 'phone', code: 'USER_PHONE_TAKEN' },
      ],
    });

    const other = await createViaApi({});
    const update = await call(api, 'PATCH', `/admin/users/${other.body.id}`, {
      token: superAdmin.token,
      body: { version: other.body.version, phone: takenPhone },
    });
    expect(update.status).toBe(409);
    expect(update.body).toMatchObject({ errors: [{ path: 'phone', code: 'USER_PHONE_TAKEN' }] });

    const noIdentifier = await call(api, 'PATCH', `/admin/users/${other.body.id}`, {
      token: superAdmin.token,
      body: { version: other.body.version, email: null },
    });
    expect(noIdentifier.status).toBe(422);
    expect(noIdentifier.body).toMatchObject({
      code: 'USER_IDENTIFIER_REQUIRED',
      errors: [{ path: 'email' }, { path: 'phone' }],
    });
  });

  it('refuse un rôle d’un autre public, un périmètre indisponible, une agence inconnue', async () => {
    const driverRole = await createViaApi({ roleIds: [await roleId('LIVREUR')] });
    expect(driverRole.body).toMatchObject({ code: 'ROLE_AUDIENCE_MISMATCH' });
    const unknownRole = await createViaApi({ roleIds: [randomUUID()] });
    expect(unknownRole.body).toMatchObject({ code: 'ROLE_NOT_FOUND' });
    const account = await createViaApi({
      scopes: [{ scopeType: 'ACCOUNT', scopeId: randomUUID() }],
    });
    expect(account.body).toMatchObject({ code: 'SCOPE_TYPE_NOT_SUPPORTED' });
    const branch = await createViaApi({ scopes: [{ scopeType: 'BRANCH', scopeId: randomUUID() }] });
    expect(branch.body).toMatchObject({ code: 'BRANCH_NOT_FOUND' });
  });

  it('décision n° 58 : un livreur est rattaché à une seule agence', async () => {
    const livreurRoleId = await roleId('LIVREUR');
    const driver = (scopes: unknown[]) =>
      createViaApi({ audience: 'DRIVER', roleIds: [livreurRoleId], scopes });
    const created = await driver([{ scopeType: 'BRANCH', scopeId: branchA }]);
    expect(created.status).toBe(201);
    for (const scopes of [
      [{ scopeType: 'GLOBAL' }],
      [
        { scopeType: 'BRANCH', scopeId: branchA },
        { scopeType: 'BRANCH', scopeId: branchB },
      ],
      [],
    ]) {
      const refused = await driver(scopes);
      expect(refused.status).toBe(422);
      expect(refused.body).toMatchObject({ code: 'DRIVER_SCOPE_SINGLE_BRANCH' });
    }
    const update = await call<{ code?: string }>(
      api,
      'PUT',
      `/admin/users/${created.body.id}/scopes`,
      {
        token: superAdmin.token,
        body: {
          version: created.body.version,
          scopes: [
            { scopeType: 'BRANCH', scopeId: branchA },
            { scopeType: 'BRANCH', scopeId: branchB },
          ],
        },
      },
    );
    expect(update.body).toMatchObject({ code: 'DRIVER_SCOPE_SINGLE_BRANCH' });
  });

  it('DAT §10 : changer les rôles coupe le jeton en cours, le nouveau porte les nouveaux droits', async () => {
    const target = await createUser(api, {
      roles: ['MAGASINIER'],
      scope: { branchIds: [branchA] },
    });
    const oldToken = await tokenFor(target.id);
    expect((await call(api, 'GET', '/me', { token: oldToken })).status).toBe(200);

    const response = await call<AdminUser>(api, 'PUT', `/admin/users/${target.id}/roles`, {
      token: superAdmin.token,
      body: { version: 1, roleIds: [await roleId('CHEF_DEPOT')] },
    });
    expect(response.status, JSON.stringify(response.body)).toBe(200);
    expect(response.body.version).toBe(2);

    expect((await call(api, 'GET', '/me', { token: oldToken })).status).toBe(401);
    const me = await call<{ permissions: Record<string, string> }>(api, 'GET', '/me', {
      token: await tokenFor(target.id),
    });
    expect(me.body.permissions['ops.runsheet']).toBe('APPROVE');
    expect(
      await api.prisma.auditLog.count({
        where: { action: 'identity.user.roles_changed', targetId: target.id },
      }),
    ).toBe(1);
  });

  it('DAT §8 : une version périmée est refusée (409)', async () => {
    const target = await createUser(api, {
      roles: ['MAGASINIER'],
      scope: { branchIds: [branchA] },
    });
    const first = await call(api, 'PATCH', `/admin/users/${target.id}`, {
      token: superAdmin.token,
      body: { version: 1, displayName: 'Premier' },
    });
    expect(first.status).toBe(200);
    const second = await call(api, 'PATCH', `/admin/users/${target.id}`, {
      token: superAdmin.token,
      body: { version: 1, displayName: 'Second' },
    });
    expect(second.status).toBe(409);
    expect(second.body).toMatchObject({ code: 'VERSION_CONFLICT' });
  });

  it('couper le compte révoque ses sessions ; le réactiver permet de se reconnecter', async () => {
    const target = await createUser(api, {
      roles: ['MAGASINIER'],
      scope: { branchIds: [branchA] },
    });
    const token = await login(api, target.email);
    const disabled = await call<AdminUser>(api, 'POST', `/admin/users/${target.id}/disable`, {
      token: superAdmin.token,
      body: { version: 1 },
    });
    expect(disabled.body.status).toBe('DISABLED');
    expect((await call(api, 'GET', '/me', { token })).status).toBe(401);
    await expect(login(api, target.email)).rejects.toThrow();

    await call(api, 'POST', `/admin/users/${target.id}/enable`, {
      token: superAdmin.token,
      body: { version: disabled.body.version },
    });
    expect(await login(api, target.email)).toBeTypeOf('string');
  });

  it('nouveau mot de passe : appliqué, sessions coupées', async () => {
    const target = await createUser(api, {
      roles: ['MAGASINIER'],
      scope: { branchIds: [branchA] },
    });
    const token = await login(api, target.email);
    const password = 'Une autre phrase de passe 2027';
    const response = await call(api, 'POST', `/admin/users/${target.id}/password`, {
      token: superAdmin.token,
      body: { version: 1, password },
    });
    expect(response.status).toBe(200);
    expect((await call(api, 'GET', '/me', { token })).status).toBe(401);
    const relogin = await call(api, 'POST', '/auth/login', {
      body: { identifier: target.email, password },
    });
    expect(relogin.body).toMatchObject({ status: 'AUTHENTICATED' });
  });

  describe('Décision n° 61 : accès envoyés ou copiés, suppression douce', () => {
    it('copier les accès : nouveau mot de passe renvoyé une fois, ancien refusé, sessions coupées', async () => {
      const target = await createUser(api, {
        roles: ['MAGASINIER'],
        scope: { branchIds: [branchA] },
      });
      const token = await login(api, target.email);
      const response = await call<{ user: AdminUser; password: string | null }>(
        api,
        'POST',
        `/admin/users/${target.id}/credentials`,
        { token: superAdmin.token, body: { version: 1, delivery: 'COPY' } },
      );
      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(response.body.password).toMatch(/^[a-z2-9]{8}$/);
      expect(response.body.user.version).toBe(2);
      expect((await call(api, 'GET', '/me', { token })).status).toBe(401);
      await expect(login(api, target.email)).rejects.toThrow();
      const relogin = await call(api, 'POST', '/auth/login', {
        body: { identifier: target.email, password: response.body.password },
      });
      expect(relogin.body).toMatchObject({ status: 'AUTHENTICATED' });
      expect(api.mailbox.messages).toHaveLength(0);
      const audit = await api.prisma.auditLog.findFirstOrThrow({
        where: { action: 'identity.user.credentials_issued', targetId: target.id },
      });
      expect(JSON.stringify(audit)).not.toContain(response.body.password!);
    });

    it('envoyer les accès par e-mail : mot de passe dans l’e-mail, jamais dans la réponse', async () => {
      const target = await createUser(api, {
        roles: ['MAGASINIER'],
        scope: { branchIds: [branchA] },
      });
      const response = await call<{ user: AdminUser; password: string | null }>(
        api,
        'POST',
        `/admin/users/${target.id}/credentials`,
        { token: superAdmin.token, body: { version: 1, delivery: 'EMAIL' } },
      );
      expect(response.status).toBe(200);
      expect(response.body.password).toBeNull();
      const message = api.mailbox.messages.findLast((m) => m.to === target.email);
      const password = message?.text.match(/^Mot de passe provisoire : (\S+)$/m)?.[1];
      expect(message?.text).toContain('/login');
      expect(password).toBeDefined();
      const relogin = await call(api, 'POST', '/auth/login', {
        body: { identifier: target.email, password },
      });
      expect(relogin.body).toMatchObject({ status: 'AUTHENTICATED' });
    });

    it('e-mail impossible : compte sans adresse refusé ; serveur en panne, rien ne change', async () => {
      const phoneOnly = await createUser(api, {
        roles: ['MAGASINIER'],
        scope: { branchIds: [branchA] },
        phoneOnly: true,
      });
      const missing = await call(api, 'POST', `/admin/users/${phoneOnly.id}/credentials`, {
        token: superAdmin.token,
        body: { version: 1, delivery: 'EMAIL' },
      });
      expect(missing.status).toBe(422);
      expect(missing.body).toMatchObject({ code: 'CREDENTIALS_EMAIL_MISSING' });

      const target = await createUser(api, {
        roles: ['MAGASINIER'],
        scope: { branchIds: [branchA] },
      });
      const token = await login(api, target.email);
      api.mailbox.failing = true;
      const failed = await call(api, 'POST', `/admin/users/${target.id}/credentials`, {
        token: superAdmin.token,
        body: { version: 1, delivery: 'EMAIL' },
      });
      api.mailbox.failing = false;
      expect(failed.status).toBe(503);
      expect(failed.body).toMatchObject({ code: 'CREDENTIALS_EMAIL_FAILED' });
      // Transaction annulée : ancien mot de passe valable, session ouverte, version inchangée
      expect((await call(api, 'GET', '/me', { token })).status).toBe(200);
      expect(await login(api, target.email)).toBeTypeOf('string');
      expect((await adminUser(target.id)).version).toBe(1);
    });

    it('supprimer : compte introuvable ensuite, sessions coupées, identifiants réutilisables', async () => {
      const target = await createUser(api, {
        roles: ['MAGASINIER'],
        scope: { branchIds: [branchA] },
      });
      const token = await login(api, target.email);
      const stale = await call(api, 'DELETE', `/admin/users/${target.id}?version=9`, {
        token: superAdmin.token,
      });
      expect(stale.status).toBe(409);
      const deleted = await call(api, 'DELETE', `/admin/users/${target.id}?version=1`, {
        token: superAdmin.token,
      });
      expect(deleted.status).toBe(204);
      expect((await call(api, 'GET', '/me', { token })).status).toBe(401);
      await expect(login(api, target.email)).rejects.toThrow();
      expect(
        (await call(api, 'GET', `/admin/users/${target.id}`, { token: superAdmin.token })).status,
      ).toBe(404);
      const list = await call<{ items: AdminUser[] }>(api, 'GET', '/admin/users?pageSize=100', {
        token: superAdmin.token,
      });
      expect(list.body.items.map((u) => u.id)).not.toContain(target.id);
      const row = await api.prisma.user.findUniqueOrThrow({ where: { id: target.id } });
      expect(row).toMatchObject({ status: 'DISABLED', email: null, phone: null });
      expect(row.deletedAt).toBeInstanceOf(Date);
      const recreated = await createViaApi({
        audience: 'STAFF',
        displayName: 'Même adresse',
        email: target.email,
        roleIds: [await roleId('MAGASINIER')],
        scopes: [{ scopeType: 'BRANCH', scopeId: branchA }],
      });
      expect(recreated.status).toBe(201);
      const audit = await api.prisma.auditLog.findFirstOrThrow({
        where: { action: 'identity.user.deleted', targetId: target.id },
      });
      expect(audit.before).toMatchObject({ status: 'ACTIVE', hasEmail: true });
    });

    it('supprimer : jamais son propre compte, ni le dernier Super Admin', async () => {
      const self = await call(api, 'DELETE', `/admin/users/${superAdmin.id}?version=1`, {
        token: superAdmin.token,
      });
      expect(self.body).toMatchObject({ code: 'ACCESS_SELF_FORBIDDEN' });

      await api.prisma.userRole.deleteMany({ where: { userId: superAdmin.id } });
      const all = Object.fromEntries(
        (
          await api.prisma.rolePermission.findMany({ where: { role: { code: 'SUPER_ADMIN' } } })
        ).map((p) => [p.featureKey, p.level]),
      );
      const actor = await actorWith(all, { global: true });
      const target = await createUser(api, { roles: ['SUPER_ADMIN'], scope: { global: true } });
      const last = await call(api, 'DELETE', `/admin/users/${target.id}?version=1`, {
        token: actor.token,
      });
      expect(last.status).toBe(409);
      expect(last.body).toMatchObject({ code: 'LAST_SUPER_ADMIN' });
      expect((await adminUser(target.id, actor.token)).status).toBe('ACTIVE');
    });
  });

  it('Décision 96 : pages numérotées avec le total, les plus récents d’abord', async () => {
    type Page = { items: AdminUser[]; page: number; pageSize: number; total: number };
    const get = (query: string) =>
      call<Page>(api, 'GET', `/admin/users?branchId=${branchA}&${query}`, {
        token: superAdmin.token,
      });
    const created: string[] = [];
    for (let i = 0; i < 27; i++)
      created.push(
        (await createUser(api, { roles: ['MAGASINIER'], scope: { branchIds: [branchA] } })).id,
      );

    const all = await get('pageSize=100');
    const ids = all.body.items.map((u) => u.id);
    expect(all.body.total).toBe(ids.length);
    // Le dernier compte créé en tête
    expect(ids.slice(0, 27)).toEqual([...created].reverse());

    // 25 lignes par défaut, page 1
    expect((await get('')).body).toMatchObject({ page: 1, pageSize: 25, total: all.body.total });

    const first = await get('page=1&pageSize=25');
    expect(first.body.items.map((u) => u.id)).toEqual(ids.slice(0, 25));
    const second = await get('page=2&pageSize=25');
    expect(second.body).toMatchObject({ page: 2, pageSize: 25, total: all.body.total });
    // Sans doublon ni trou d’une page à l’autre
    expect(second.body.items.map((u) => u.id)).toEqual(ids.slice(25, 50));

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

describe('décision n° 50 : garde-fous', () => {
  it('(2) jamais sur son propre compte', async () => {
    const response = await call(api, 'POST', `/admin/users/${superAdmin.id}/disable`, {
      token: superAdmin.token,
      body: { version: 1 },
    });
    expect(response.status).toBe(403);
    expect(response.body).toMatchObject({ code: 'ACCESS_SELF_FORBIDDEN' });
  });

  it('(1) ni rôle ni droits au-delà des siens, ni prise de main sur un compte plus fort', async () => {
    const actor = await actorWith({ access: 'APPROVE', 'ops.dock': 'READ' }, { global: true });
    const role = await call(api, 'POST', '/admin/roles', {
      token: actor.token,
      body: { name: 'Quai complet', audience: 'STAFF', permissions: { 'ops.dock': 'WRITE' } },
    });
    expect(role.status).toBe(403);
    expect(role.body).toMatchObject({
      code: 'GRANT_EXCEEDS_OWN_RIGHTS',
      errors: [{ path: 'permissions.ops.dock' }],
    });

    const assign = await createViaApi({}, actor.token);
    expect(assign.body).toMatchObject({ code: 'GRANT_EXCEEDS_OWN_RIGHTS' });

    const takeover = await call(api, 'POST', `/admin/users/${superAdmin.id}/password`, {
      token: actor.token,
      body: { version: 1, password: 'Une autre phrase de passe 2027' },
    });
    expect(takeover.status).toBe(403);
    expect(takeover.body).toMatchObject({ code: 'GRANT_EXCEEDS_OWN_RIGHTS' });
  });

  it('(1) un auteur d’agence ne voit que ses comptes et ne donne pas un périmètre plus large', async () => {
    const actor = await actorWith(
      { access: 'APPROVE', 'ops.dock': 'WRITE' },
      { branchIds: [branchA] },
    );
    const weaker = await customRole({ 'ops.dock': 'READ' });
    const other = await createUser(api, { roles: ['MAGASINIER'], scope: { branchIds: [branchB] } });
    const mine = await createUser(api, { roles: [weaker.code], scope: { branchIds: [branchA] } });

    expect(
      (await call(api, 'GET', `/admin/users/${other.id}`, { token: actor.token })).status,
    ).toBe(404);
    const list = await call<{ items: AdminUser[] }>(api, 'GET', '/admin/users', {
      token: actor.token,
    });
    const ids = list.body.items.map((u) => u.id);
    expect(ids).toContain(mine.id);
    expect(ids).not.toContain(other.id);

    const widen = await call(api, 'PUT', `/admin/users/${mine.id}/scopes`, {
      token: actor.token,
      body: { version: 1, scopes: [{ scopeType: 'GLOBAL' }] },
    });
    expect(widen.status).toBe(403);
    expect(widen.body).toMatchObject({ code: 'SCOPE_EXCEEDS_OWN_SCOPE' });
  });

  it('(3) il reste toujours un Super Admin actif à périmètre global', async () => {
    // Auteur qui a tous les droits sans être Super Admin : la cible est le seul Super Admin
    await api.prisma.userRole.deleteMany({ where: { userId: superAdmin.id } });
    const all = Object.fromEntries(
      (
        await api.prisma.rolePermission.findMany({
          where: { role: { code: 'SUPER_ADMIN' } },
        })
      ).map((p) => [p.featureKey, p.level]),
    );
    const actor = await actorWith(all, { global: true });
    const target = await createUser(api, { roles: ['SUPER_ADMIN'], scope: { global: true } });

    const disable = await call(api, 'POST', `/admin/users/${target.id}/disable`, {
      token: actor.token,
      body: { version: 1 },
    });
    expect(disable.status).toBe(409);
    expect(disable.body).toMatchObject({ code: 'LAST_SUPER_ADMIN' });
    const scopes = await call(api, 'PUT', `/admin/users/${target.id}/scopes`, {
      token: actor.token,
      body: { version: 1, scopes: [{ scopeType: 'BRANCH', scopeId: branchA }] },
    });
    // Le rôle Super Admin impose déjà le périmètre global (décision n° 59)
    expect(scopes.body).toMatchObject({ code: 'SCOPE_NOT_ALLOWED_BY_ROLES' });
    const roles = await call(api, 'PUT', `/admin/users/${target.id}/roles`, {
      token: actor.token,
      body: { version: 1, roleIds: [await roleId('FINANCE')] },
    });
    expect(roles.body).toMatchObject({ code: 'LAST_SUPER_ADMIN' });
    // Rien n'a changé (transaction annulée)
    expect((await adminUser(target.id, actor.token)).status).toBe('ACTIVE');

    await createUser(api, { roles: ['SUPER_ADMIN'], scope: { global: true } });
    const allowed = await call(api, 'POST', `/admin/users/${target.id}/disable`, {
      token: actor.token,
      body: { version: 1 },
    });
    expect(allowed.status).toBe(200);
  });

  it('(4) désactiver la 2FA d’un compte demande Validation', async () => {
    const actor = await actorWith({ access: 'WRITE', 'ops.dock': 'WRITE' }, { global: true });
    // Cible aux droits inférieurs à ceux de l'auteur (garde-fou 1)
    const weaker = await customRole({ 'ops.dock': 'READ' });
    const target = await createUser(api, { roles: [weaker.code], scope: { branchIds: [branchA] } });
    const refused = await call(api, 'PUT', `/admin/users/${target.id}/mfa`, {
      token: actor.token,
      body: { version: 1, mfaEnabled: false },
    });
    expect(refused.status).toBe(403);
    expect(refused.body).toMatchObject({ code: 'MFA_DISABLE_REQUIRES_APPROVAL' });

    const enabled = await call<AdminUser>(api, 'PUT', `/admin/users/${target.id}/mfa`, {
      token: actor.token,
      body: { version: 1, mfaEnabled: true },
    });
    expect(enabled.body).toMatchObject({ mfaEnabled: true });

    const approved = await call<AdminUser>(api, 'PUT', `/admin/users/${target.id}/mfa`, {
      token: superAdmin.token,
      body: { version: enabled.body.version, mfaEnabled: false },
    });
    expect(approved.body).toMatchObject({ mfaEnabled: false });
    const audits = await api.prisma.auditLog.findMany({
      where: { action: 'identity.user.mfa_changed', targetId: target.id },
    });
    expect(audits).toHaveLength(2);
    expect(audits.map((a) => a.after)).toEqual(
      expect.arrayContaining([{ mfaEnabled: true }, { mfaEnabled: false }]),
    );
  });
});

describe('décision n° 50 : rôles', () => {
  it('crée un rôle personnalisé, l’attribue, change ses droits : le titulaire suit', async () => {
    const created = await call<{ id: string; version: number; isSystem: boolean }>(
      api,
      'POST',
      '/admin/roles',
      {
        token: superAdmin.token,
        body: { name: 'Contrôle quai', audience: 'STAFF', permissions: { 'ops.dock': 'READ' } },
      },
    );
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    expect(created.body.isSystem).toBe(false);

    const holder = await createViaApi({ roleIds: [created.body.id] });
    const oldToken = await tokenFor(holder.body.id);

    const updated = await call(api, 'PATCH', `/admin/roles/${created.body.id}`, {
      token: superAdmin.token,
      body: {
        version: created.body.version,
        permissions: { 'ops.dock': 'HIDDEN', 'ops.sorting': 'WRITE' },
      },
    });
    expect(updated.status, JSON.stringify(updated.body)).toBe(200);
    expect(updated.body).toMatchObject({ permissions: { 'ops.sorting': 'WRITE' }, holders: 1 });
    expect((updated.body.permissions as Record<string, string>)['ops.dock']).toBeUndefined();

    expect((await call(api, 'GET', '/me', { token: oldToken })).status).toBe(401);
    const me = await call<{ permissions: Record<string, string> }>(api, 'GET', '/me', {
      token: await tokenFor(holder.body.id),
    });
    expect(me.body.permissions).toEqual({ 'ops.sorting': 'WRITE' });

    const inUse = await call(api, 'DELETE', `/admin/roles/${created.body.id}?version=2`, {
      token: superAdmin.token,
    });
    expect(inUse.body).toMatchObject({ code: 'ROLE_IN_USE' });
  });

  it('refuse un nom pris, une fonction hors catalogue, de toucher aux droits du Super Admin', async () => {
    const taken = await call(api, 'POST', '/admin/roles', {
      token: superAdmin.token,
      body: { name: 'chef dépôt', audience: 'STAFF' },
    });
    expect(taken.body).toMatchObject({ code: 'ROLE_NAME_TAKEN' });

    const unknown = await call(api, 'POST', '/admin/roles', {
      token: superAdmin.token,
      body: { name: 'Inventé', audience: 'STAFF', permissions: { 'ops.inventee': 'READ' } },
    });
    expect(unknown.status).toBe(422);
    expect(unknown.body).toMatchObject({ code: 'UNKNOWN_FEATURE' });

    const superAdminRole = await api.prisma.role.findUniqueOrThrow({
      where: { code: 'SUPER_ADMIN' },
    });
    const locked = await call(api, 'PATCH', `/admin/roles/${superAdminRole.id}`, {
      token: superAdmin.token,
      body: { version: superAdminRole.version, permissions: { finance: 'READ' } },
    });
    expect(locked.body).toMatchObject({ code: 'ROLE_LOCKED' });
  });

  it('décision n° 56 : la sensibilité se règle sur le rôle, sans toucher la 2FA des titulaires', async () => {
    const created = await call<{ id: string; mfaRequired: boolean; version: number }>(
      api,
      'POST',
      '/admin/roles',
      {
        token: superAdmin.token,
        body: { name: 'Rôle sensible créé', audience: 'STAFF', mfaRequired: true },
      },
    );
    expect(created.status).toBe(201);
    expect(created.body.mfaRequired).toBe(true);

    const standard = await call<{ mfaRequired: boolean }>(api, 'POST', '/admin/roles', {
      token: superAdmin.token,
      body: { name: 'Rôle standard créé', audience: 'STAFF' },
    });
    expect(standard.body.mfaRequired).toBe(false);

    // Rôles livrés sensibles du catalogue
    const sensitive = await api.prisma.role.findMany({
      where: { code: { in: ['CAISSIER_GENERAL', 'DIRECTEUR_COMMERCIAL'] } },
    });
    expect(sensitive.map((role) => role.mfaRequired)).toEqual([true, true]);

    const finance = await api.prisma.role.findUniqueOrThrow({ where: { code: 'FINANCE' } });
    const holder = await createUser(api, { roles: ['FINANCE'], mfaEnabled: true });
    const updated = await call<{ mfaRequired: boolean }>(
      api,
      'PATCH',
      `/admin/roles/${finance.id}`,
      { token: superAdmin.token, body: { version: finance.version, mfaRequired: false } },
    );
    expect(updated.status).toBe(200);
    expect(updated.body.mfaRequired).toBe(false);
    // Décision n° 55 : la 2FA des comptes existants ne suit pas la sensibilité
    const account = await api.prisma.user.findUniqueOrThrow({ where: { id: holder.id } });
    expect(account.mfaEnabled).toBe(true);
    const audit = await api.prisma.auditLog.findFirst({
      where: { action: 'identity.role.updated', targetId: finance.id },
      orderBy: { at: 'desc' },
    });
    expect(audit).toMatchObject({ before: { mfaRequired: true }, after: { mfaRequired: false } });

    const superAdminRole = await api.prisma.role.findUniqueOrThrow({
      where: { code: 'SUPER_ADMIN' },
    });
    const locked = await call(api, 'PATCH', `/admin/roles/${superAdminRole.id}`, {
      token: superAdmin.token,
      body: { version: superAdminRole.version, mfaRequired: false },
    });
    expect(locked.body).toMatchObject({ code: 'ROLE_LOCKED' });
  });

  it('un rôle livré n’est jamais supprimé ; un rôle sans titulaire l’est', async () => {
    const system = await api.prisma.role.findUniqueOrThrow({ where: { code: 'MAGASINIER' } });
    const refused = await call(
      api,
      'DELETE',
      `/admin/roles/${system.id}?version=${system.version}`,
      {
        token: superAdmin.token,
      },
    );
    expect(refused.body).toMatchObject({ code: 'ROLE_SYSTEM' });

    const custom = await customRole({ 'ops.dock': 'READ' });
    const stale = await call(api, 'DELETE', `/admin/roles/${custom.id}?version=9`, {
      token: superAdmin.token,
    });
    expect(stale.body).toMatchObject({ code: 'VERSION_CONFLICT' });
    const deleted = await call(api, 'DELETE', `/admin/roles/${custom.id}?version=1`, {
      token: superAdmin.token,
    });
    expect(deleted.status).toBe(204);
    expect(
      await api.prisma.auditLog.count({
        where: { action: 'identity.role.deleted', targetId: custom.id },
      }),
    ).toBe(1);
  });

  describe('Décision n° 67 : suppression douce d’un rôle', () => {
    it('la ligne et ses droits restent ; le rôle disparaît, ne s’attribue plus, son nom est libéré', async () => {
      const created = await call<{ id: string; name: string }>(api, 'POST', '/admin/roles', {
        token: superAdmin.token,
        body: { name: 'Rôle à supprimer', audience: 'STAFF', permissions: { 'ops.dock': 'READ' } },
      });
      expect(created.status).toBe(201);
      const id = created.body.id;

      const deleted = await call(api, 'DELETE', `/admin/roles/${id}?version=1`, {
        token: superAdmin.token,
      });
      expect(deleted.status).toBe(204);

      const row = await api.prisma.role.findUniqueOrThrow({
        where: { id },
        include: { permissions: true },
      });
      expect(row.deletedAt).toBeInstanceOf(Date);
      expect(row.permissions.map((p) => p.featureKey)).toEqual(['ops.dock']);

      expect(
        (await call(api, 'GET', `/admin/roles/${id}`, { token: superAdmin.token })).status,
      ).toBe(404);
      const list = await call<{ id: string }[]>(api, 'GET', '/admin/roles', {
        token: superAdmin.token,
      });
      expect(list.body.map((r) => r.id)).not.toContain(id);

      const again = await call(api, 'DELETE', `/admin/roles/${id}?version=2`, {
        token: superAdmin.token,
      });
      expect(again.status).toBe(404);

      const assigned = await createViaApi({ roleIds: [id] });
      expect(assigned.body).toMatchObject({ code: 'ROLE_NOT_FOUND' });

      const reused = await call(api, 'POST', '/admin/roles', {
        token: superAdmin.token,
        body: { name: 'Rôle à supprimer', audience: 'STAFF' },
      });
      expect(reused.status, JSON.stringify(reused.body)).toBe(201);
    });

    it('un rôle porté seulement par des comptes supprimés se supprime ; il ne donne plus aucun droit', async () => {
      const role = await customRole({ finance: 'READ' });
      const holder = await createViaApi({ roleIds: [role.id] });
      expect(holder.status, JSON.stringify(holder.body)).toBe(201);

      const listed = await call<{ id: string; holders: number }[]>(api, 'GET', '/admin/roles', {
        token: superAdmin.token,
      });
      expect(listed.body.find((r) => r.id === role.id)?.holders).toBe(1);

      const removedUser = await call(api, 'DELETE', `/admin/users/${holder.body.id}?version=1`, {
        token: superAdmin.token,
      });
      expect(removedUser.status).toBe(204);

      const deleted = await call(api, 'DELETE', `/admin/roles/${role.id}?version=1`, {
        token: superAdmin.token,
      });
      expect(deleted.status, JSON.stringify(deleted.body)).toBe(204);

      // Un compte encore attaché au rôle supprimé (attribution concurrente) n'en reçoit aucun droit
      const other = await createUser(api, { roles: ['MAGASINIER'] });
      await api.prisma.userRole.create({ data: { userId: other.id, roleId: role.id } });
      const me = await call<{ permissions: Record<string, string> }>(api, 'GET', '/me', {
        token: await tokenFor(other.id),
      });
      expect(me.status).toBe(200);
      expect(me.body.permissions.finance).toBeUndefined();
    });
  });

  it('les droits d’un rôle livré changés par l’administration survivent au seed', async () => {
    const role = await api.prisma.role.findUniqueOrThrow({ where: { code: 'MAGASINIER' } });
    const response = await call(api, 'PATCH', `/admin/roles/${role.id}`, {
      token: superAdmin.token,
      body: {
        version: role.version,
        name: 'Agent de quai',
        permissions: { 'ops.dock': 'HIDDEN', 'ops.tools': 'READ' },
      },
    });
    expect(response.status, JSON.stringify(response.body)).toBe(200);

    await seedReference(api.prisma);

    const after = await api.prisma.role.findUniqueOrThrow({
      where: { code: 'MAGASINIER' },
      include: { permissions: true },
    });
    const levels = Object.fromEntries(after.permissions.map((p) => [p.featureKey, p.level]));
    expect(after.name).toBe('Agent de quai');
    expect(levels['ops.dock']).toBe('HIDDEN');
    expect(levels['ops.tools']).toBe('READ');
  });

  it('catalogue des fonctions et liste des rôles du personnel et des livreurs', async () => {
    const catalogue = await call<{ levels: string[]; features: { key: string }[] }>(
      api,
      'GET',
      '/admin/permissions',
      { token: superAdmin.token },
    );
    expect(catalogue.body.levels).toEqual(['HIDDEN', 'READ', 'WRITE', 'APPROVE']);
    expect(catalogue.body.features.map((f) => f.key)).toContain('access');

    const roles = await call<{ code: string | null; audience: string }[]>(
      api,
      'GET',
      '/admin/roles',
      {
        token: superAdmin.token,
      },
    );
    const codes = roles.body.map((r) => r.code);
    expect(codes).toEqual(expect.arrayContaining(['SUPER_ADMIN', 'LIVREUR']));
    expect(codes).not.toContain('PRO_GERANT');
  });
});

describe('décision n° 59 : périmètre imposé par les rôles', () => {
  const putRoles = (id: string, body: Record<string, unknown>) =>
    call<AdminUser & { code?: string }>(api, 'PUT', `/admin/users/${id}/roles`, {
      token: superAdmin.token,
      body,
    });

  it('catalogue des rôles livrés', async () => {
    const kinds = Object.fromEntries(
      (await api.prisma.role.findMany({ where: { isSystem: true } })).map((r) => [
        r.code,
        r.scopeKind,
      ]),
    );
    expect(kinds).toMatchObject({
      SUPER_ADMIN: 'GLOBAL',
      FINANCE: 'GLOBAL',
      AGENT_SAV: 'GLOBAL',
      COMMERCIAL: 'MULTI_BRANCH',
      CHEF_DEPOT: 'SINGLE_BRANCH',
      LIVREUR: 'SINGLE_BRANCH',
      PRO_GERANT: null,
    });
  });

  it('création : le périmètre doit être celui du rôle', async () => {
    const twoBranches = [
      { scopeType: 'BRANCH', scopeId: branchA },
      { scopeType: 'BRANCH', scopeId: branchB },
    ];
    // Une seule agence (Magasinier)
    expect((await createViaApi({ scopes: twoBranches })).body).toMatchObject({
      code: 'SCOPE_NOT_ALLOWED_BY_ROLES',
      errors: [{ path: 'scopes', code: 'SINGLE_BRANCH' }],
    });
    expect((await createViaApi({ scopes: [{ scopeType: 'GLOBAL' }] })).status).toBe(422);
    // Plusieurs agences (Commercial) : une ou plusieurs, jamais Global
    const commercial = await roleId('COMMERCIAL');
    expect((await createViaApi({ roleIds: [commercial], scopes: twoBranches })).status).toBe(201);
    expect(
      (await createViaApi({ roleIds: [commercial], scopes: [{ scopeType: 'GLOBAL' }] })).body,
    ).toMatchObject({ code: 'SCOPE_NOT_ALLOWED_BY_ROLES' });
    // Global (Finance)
    const finance = await roleId('FINANCE');
    expect(
      (await createViaApi({ roleIds: [finance], scopes: [{ scopeType: 'GLOBAL' }] })).status,
    ).toBe(201);
    expect((await createViaApi({ roleIds: [finance] })).status).toBe(422);
  });

  it('plusieurs rôles : le plus large s’applique', async () => {
    const roleIds = [await roleId('MAGASINIER'), await roleId('FINANCE')];
    expect((await createViaApi({ roleIds })).body).toMatchObject({
      code: 'SCOPE_NOT_ALLOWED_BY_ROLES',
      errors: [{ code: 'GLOBAL' }],
    });
    expect((await createViaApi({ roleIds, scopes: [{ scopeType: 'GLOBAL' }] })).status).toBe(201);
  });

  it('changer les rôles : refusé si le périmètre ne convient plus, accepté avec le nouveau périmètre', async () => {
    const created = await createViaApi({});
    const finance = await roleId('FINANCE');
    const refused = await putRoles(created.body.id, {
      version: created.body.version,
      roleIds: [finance],
    });
    expect(refused.body).toMatchObject({ code: 'SCOPE_NOT_ALLOWED_BY_ROLES' });
    const accepted = await putRoles(created.body.id, {
      version: created.body.version,
      roleIds: [finance],
      scopes: [{ scopeType: 'GLOBAL' }],
    });
    expect(accepted.status, JSON.stringify(accepted.body)).toBe(200);
    expect(accepted.body.scopes).toEqual([{ scopeType: 'GLOBAL', scopeId: null }]);
    const audit = await api.prisma.auditLog.findFirst({
      where: { action: 'identity.user.roles_changed', targetId: created.body.id },
      orderBy: { at: 'desc' },
    });
    expect(audit).toMatchObject({ after: { scopes: [{ scopeType: 'GLOBAL' }] } });

    const scopes = await call(api, 'PUT', `/admin/users/${created.body.id}/scopes`, {
      token: superAdmin.token,
      body: {
        version: accepted.body.version,
        scopes: [{ scopeType: 'BRANCH', scopeId: branchA }],
      },
    });
    expect(scopes.body).toMatchObject({ code: 'SCOPE_NOT_ALLOWED_BY_ROLES' });
  });

  it('rôle : type choisi, modifiable sans toucher les comptes ; Super Admin et livreurs verrouillés', async () => {
    const created = await call<{ id: string; scopeKind: string; version: number }>(
      api,
      'POST',
      '/admin/roles',
      {
        token: superAdmin.token,
        body: { name: 'Rôle régional', audience: 'STAFF', scopeKind: 'MULTI_BRANCH' },
      },
    );
    expect(created.status).toBe(201);
    expect(created.body.scopeKind).toBe('MULTI_BRANCH');
    const standard = await call<{ scopeKind: string }>(api, 'POST', '/admin/roles', {
      token: superAdmin.token,
      body: { name: 'Rôle par défaut', audience: 'STAFF' },
    });
    expect(standard.body.scopeKind).toBe('SINGLE_BRANCH');
    const driverRole = await call(api, 'POST', '/admin/roles', {
      token: superAdmin.token,
      body: { name: 'Livreur régional', audience: 'DRIVER', scopeKind: 'MULTI_BRANCH' },
    });
    expect(driverRole.body).toMatchObject({ code: 'DRIVER_SCOPE_SINGLE_BRANCH' });

    const chef = await api.prisma.role.findUniqueOrThrow({ where: { code: 'CHEF_DEPOT' } });
    const holder = await createUser(api, {
      roles: ['CHEF_DEPOT'],
      scope: { branchIds: [branchA] },
    });
    const updated = await call<{ scopeKind: string }>(api, 'PATCH', `/admin/roles/${chef.id}`, {
      token: superAdmin.token,
      body: { version: chef.version, scopeKind: 'GLOBAL' },
    });
    expect(updated.status).toBe(200);
    expect(updated.body.scopeKind).toBe('GLOBAL');
    // Le titulaire garde son agence
    expect(await api.prisma.userScope.findMany({ where: { userId: holder.id } })).toMatchObject([
      { scopeType: 'BRANCH', scopeId: branchA },
    ]);
    const audit = await api.prisma.auditLog.findFirst({
      where: { action: 'identity.role.updated', targetId: chef.id },
      orderBy: { at: 'desc' },
    });
    expect(audit).toMatchObject({
      before: { scopeKind: 'SINGLE_BRANCH' },
      after: { scopeKind: 'GLOBAL' },
    });

    for (const code of ['SUPER_ADMIN', 'LIVREUR']) {
      const role = await api.prisma.role.findUniqueOrThrow({ where: { code } });
      const locked = await call(api, 'PATCH', `/admin/roles/${role.id}`, {
        token: superAdmin.token,
        body: { version: role.version, scopeKind: 'MULTI_BRANCH' },
      });
      expect(locked.status).toBeGreaterThanOrEqual(409);
    }
  });
});

describe('décision n° 60 : mots de passe faibles autorisés sur le compte', () => {
  it('création : réglage du compte enregistré, mot de passe provisoire généré (décision n° 102)', async () => {
    const created = await createViaApi({ weakPasswordAllowed: true });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ weakPasswordAllowed: true });
    expect(created.body).not.toHaveProperty('passwordWarnings');
    const audit = await api.prisma.auditLog.findFirstOrThrow({
      where: { action: 'identity.user.created', targetId: created.body.id },
    });
    expect(audit.after).toMatchObject({ weakPasswordAllowed: true });
    expect((await createViaApi({})).body).toMatchObject({ weakPasswordAllowed: false });
  });

  it('réinitialisation : suit le réglage du compte', async () => {
    const target = await createUser(api, {
      roles: ['MAGASINIER'],
      scope: { branchIds: [branchA] },
    });
    const reset = (version: number) =>
      call<AdminUser & { passwordWarnings: string[] }>(
        api,
        'POST',
        `/admin/users/${target.id}/password`,
        { token: superAdmin.token, body: { version, password: '123456' } },
      );
    expect((await reset(1)).status).toBe(422);

    const toggled = await call<AdminUser>(api, 'PUT', `/admin/users/${target.id}/weak-password`, {
      token: superAdmin.token,
      body: { version: 1, weakPasswordAllowed: true },
    });
    expect(toggled.body).toMatchObject({ weakPasswordAllowed: true, version: 2 });
    const accepted = await reset(2);
    expect(accepted.status).toBe(200);
    expect(accepted.body.passwordWarnings).toEqual(['TOO_SHORT', 'TOO_COMMON']);
    const relogin = await call(api, 'POST', '/auth/login', {
      body: { identifier: target.email, password: '123456' },
    });
    expect(relogin.body).toMatchObject({ status: 'AUTHENTICATED' });
    const audits = await api.prisma.auditLog.findMany({
      where: { targetId: target.id, action: { startsWith: 'identity.user.' } },
    });
    expect(audits.map((a) => a.action)).toEqual(
      expect.arrayContaining([
        'identity.user.weak_password_changed',
        'identity.user.password_reset',
      ]),
    );
  });

  it('interrupteur : niveau Validation, jamais sur son propre compte', async () => {
    const target = await createUser(api, {
      roles: ['MAGASINIER'],
      scope: { branchIds: [branchA] },
    });
    const writer = await actorWith({ access: 'WRITE' }, { global: true });
    const refused = await call(api, 'PUT', `/admin/users/${target.id}/weak-password`, {
      token: writer.token,
      body: { version: 1, weakPasswordAllowed: true },
    });
    expect(refused.status).toBe(403);
    const self = await call(api, 'PUT', `/admin/users/${superAdmin.id}/weak-password`, {
      token: superAdmin.token,
      body: { version: 1, weakPasswordAllowed: true },
    });
    expect(self.body).toMatchObject({ code: 'ACCESS_SELF_FORBIDDEN' });
  });

  it('changement par la personne : avertissement sans blocage si le compte le permet', async () => {
    const strict = await createUser(api, {
      roles: ['MAGASINIER'],
      scope: { branchIds: [branchA] },
    });
    const refused = await call(api, 'POST', '/auth/password', {
      token: await login(api, strict.email),
      body: { currentPassword: PASSWORD, newPassword: '123456' },
    });
    expect(refused.status).toBe(422);

    const weak = await createUser(api, {
      roles: ['MAGASINIER'],
      scope: { branchIds: [branchA] },
      weakPasswordAllowed: true,
    });
    const token = await login(api, weak.email);
    const me = await call<{ passwordPolicy: unknown }>(api, 'GET', '/me', { token });
    expect(me.body.passwordPolicy).toEqual({
      minLength: 6,
      recommendedLength: 8,
      weakAllowed: true,
    });
    const changed = await call(api, 'POST', '/auth/password', {
      token,
      body: { currentPassword: PASSWORD, newPassword: '123456' },
    });
    expect(changed.status).toBe(200);
    expect(changed.body).toEqual({ passwordWarnings: ['TOO_SHORT', 'TOO_COMMON'] });
    const audit = await api.prisma.auditLog.findFirstOrThrow({
      where: { action: 'identity.user.password_changed', targetId: weak.id },
    });
    expect(audit.after).toMatchObject({ weakPassword: true });
  });

  it('longueurs en vigueur lues par l’interface', async () => {
    const response = await call(api, 'GET', '/admin/password-policy', { token: superAdmin.token });
    expect(response.body).toEqual({ minLength: 8, weakMinLength: 6 });
  });
});
