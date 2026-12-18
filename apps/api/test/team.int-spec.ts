// Test d'intégration : demande les services de développement (`pnpm infra:up`).
// Équipe des comptes Pro Sender depuis le portail : DS-04 §3 et §3.1 (ligne 9), DS-03 §9.2, DAT §8
// `/team`, §9, §10 ; décisions n° 61, 67, 98, 102, 106 et 107.
import { randomUUID } from 'node:crypto';
import type { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { io, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TokenService } from '../src/core/auth/token.service.js';
import { ENV } from '../src/core/config/config.module.js';
import type { Env } from '../src/core/config/env.js';
import { QUEUES } from '../src/core/jobs/queues.js';
import { WorkerModule } from '../src/worker.module.js';
import {
  accountBody,
  call,
  createBranch,
  createUser,
  resetData,
  startApi,
  type TestApi,
} from './helpers.js';

interface Member {
  id: string;
  displayName: string;
  email: string | null;
  phone: string | null;
  status: string;
  locale: string;
  owner: boolean;
  role: { id: string; code: string | null; name: string } | null;
  subAccountIds: string[];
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
const roleIds: Record<string, string> = {};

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

/** Connexion au portail (sans en-tête back-office) avec les accès remis */
async function portalLogin(identifier: string, password: string) {
  return call<{ accessToken?: string; code?: string }>(api, 'POST', '/auth/login', {
    body: { identifier, password },
  });
}

async function ownerToken(account: Account, password: string): Promise<string> {
  const login = await portalLogin(account.email, password);
  expect(login.status, JSON.stringify(login.body)).toBe(200);
  return login.body.accessToken!;
}

/** Boutique créée par le gérant depuis le portail (seul à pouvoir le faire, décision n° 108) */
async function createShop(
  token: string,
  businessName: string,
): Promise<{ id: string; version: number }> {
  const response = await call<{ id: string; version: number }>(api, 'POST', '/sub-accounts', {
    token,
    body: { businessName },
  });
  expect(response.status, JSON.stringify(response.body)).toBe(201);
  return response.body;
}

const freshEmail = () => `team-${randomUUID()}@droppex.test`;

function memberBody(overrides: Record<string, unknown> = {}) {
  return {
    displayName: 'Amel Confirmatrice',
    email: freshEmail(),
    credentialsDelivery: 'COPY',
    roleId: roleIds.PRO_CONFIRMATEUR,
    ...overrides,
  };
}

async function addMember(token: string, overrides: Record<string, unknown> = {}) {
  return call<Member & { password: string | null }>(api, 'POST', '/team/users', {
    token,
    body: memberBody(overrides),
  });
}

async function addMemberOk(token: string, overrides: Record<string, unknown> = {}) {
  const response = await addMember(token, overrides);
  expect(response.status, JSON.stringify(response.body)).toBe(201);
  return response.body;
}

beforeAll(async () => {
  api = await startApi();
  await resetData(api);
  branchA = await createBranch(api, 'T_TEAM_A');
  branchB = await createBranch(api, 'T_TEAM_B');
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
  for (const role of await api.prisma.role.findMany({ where: { audience: 'MERCHANT' } })) {
    roleIds[role.code!] = role.id;
  }
});

afterAll(async () => {
  await api.close();
});

describe('DS-04 §3 : le gérant Pro gère son équipe depuis le portail (décision n° 106)', () => {
  it('GET /team/roles : les quatre profils de DS-04 §3.1, le Comptable non affectable (ligne 9)', async () => {
    const { account, password } = await createAccount();
    const owner = await ownerToken(account, password);
    const roles = await call<{ code: string; assignable: boolean }[]>(api, 'GET', '/team/roles', {
      token: owner,
    });
    expect(roles.status).toBe(200);
    expect(roles.body.map((r) => [r.code, r.assignable])).toEqual([
      ['PRO_CONFIRMATEUR', true],
      ['PRO_MAGASINIER', true],
      ['PRO_AGENT_SAV', true],
      ['PRO_COMPTABLE', false],
    ]);
  });

  it('crée un Confirmateur affecté à deux boutiques avec les accès copiés : il se connecte et ne voit que ses boutiques', async () => {
    const { account, password } = await createAccount();
    const owner = await ownerToken(account, password);
    const shopA = await createShop(owner, 'Boutique A');
    const shopB = await createShop(owner, 'Boutique B');
    const shopC = await createShop(owner, 'Boutique C');

    const created = await addMemberOk(owner, { subAccountIds: [shopB.id, shopA.id, shopB.id] });
    expect(created.password).toMatch(/^[a-z0-9]{8,}$/);
    expect(created).toMatchObject({
      owner: false,
      status: 'ACTIVE',
      role: { code: 'PRO_CONFIRMATEUR' },
      subAccountIds: [shopA.id, shopB.id].sort(),
      version: 1,
    });
    expect(api.mailbox.messages.find((m) => m.to === created.email)).toBeUndefined();

    // La liste : propriétaire d'abord, sans action possible sur lui
    const list = await call<Member[]>(api, 'GET', '/team/users', { token: owner });
    expect(list.status).toBe(200);
    expect(list.body.map((m) => [m.owner, m.role?.code ?? null])).toEqual([
      [true, null],
      [false, 'PRO_CONFIRMATEUR'],
    ]);
    const detail = await call<Member>(api, 'GET', `/team/users/${created.id}`, { token: owner });
    expect(detail.status).toBe(200);
    expect(detail.body.id).toBe(created.id);

    // Le collaborateur se connecte au portail : son périmètre porte le compte et ses boutiques
    const login = await portalLogin(created.email!, created.password!);
    expect(login.status, JSON.stringify(login.body)).toBe(200);
    const me = await call<{
      scope: { accountIds: string[]; subAccountIds: string[] };
      permissions: Record<string, string>;
    }>(api, 'GET', '/me', { token: login.body.accessToken });
    expect(me.body.scope.accountIds).toEqual([account.id]);
    expect(me.body.scope.subAccountIds).toEqual([shopA.id, shopB.id].sort());
    expect(me.body.permissions['pro.team']).toBeUndefined();
    const shops = await call<{ id: string }[]>(api, 'GET', '/sub-accounts', {
      token: login.body.accessToken,
    });
    expect(shops.body.map((s) => s.id).sort()).toEqual([shopA.id, shopB.id].sort());
    expect(shops.body.map((s) => s.id)).not.toContain(shopC.id);

    // Sans `pro.team`, le collaborateur ne lit ni ne gère l'équipe
    const forbidden = await call(api, 'GET', '/team/users', { token: login.body.accessToken });
    expect(forbidden.status).toBe(403);
    expect(forbidden.body).toMatchObject({ code: 'PERMISSION_DENIED' });

    // Audit sans donnée personnelle, événement dans l'outbox
    const audit = await api.prisma.auditLog.findFirstOrThrow({
      where: { action: 'identity.user.created', targetId: created.id },
    });
    expect(audit.after).toMatchObject({
      via: 'team',
      accountId: account.id,
      hasEmail: true,
      hasPhone: false,
      credentialsDelivery: 'COPY',
    });
    expect(JSON.stringify(audit)).not.toContain(created.email!);
    expect(JSON.stringify(audit)).not.toContain(created.password!);
    const event = await api.prisma.outboxEvent.findFirstOrThrow({
      where: { eventType: 'identity.team_member.created', aggregateId: created.id },
    });
    expect(event).toMatchObject({
      accountId: account.id,
      payload: { userId: created.id, accountId: account.id },
    });
  });

  it('décisions n° 61 et 102 : accès par e-mail avec le lien du portail ; sans e-mail, refusé ; e-mail en panne, rien n’est créé', async () => {
    const { account, password } = await createAccount();
    const owner = await ownerToken(account, password);
    const email = freshEmail();
    const created = await addMemberOk(owner, { email, credentialsDelivery: 'EMAIL' });
    expect(created.password).toBeNull();
    const message = api.mailbox.messages.findLast((m) => m.to === email);
    const portal = api.app.get<Env>(ENV).PORTAL_URL;
    expect(message?.html).toContain(new URL('/login', portal).toString());
    const provisional = message?.text.match(/^Mot de passe provisoire : (\S+)$/m)?.[1];
    expect(provisional).toBeDefined();
    expect((await portalLogin(email, provisional!)).status).toBe(200);

    // Téléphone seul (décision n° 98) : accès copiés seulement, connexion par le téléphone
    const phone = `+2162${String(Math.floor(Math.random() * 10_000_000)).padStart(7, '0')}`;
    const byEmail = await addMember(owner, {
      email: undefined,
      phone,
      credentialsDelivery: 'EMAIL',
    });
    expect(byEmail.status).toBe(422);
    expect(byEmail.body).toMatchObject({ code: 'CREDENTIALS_EMAIL_MISSING' });
    const phoneOnly = await addMemberOk(owner, { email: undefined, phone });
    expect((await portalLogin(phone, phoneOnly.password!)).status).toBe(200);

    // Ni e-mail ni téléphone : 400
    const none = await addMember(owner, { email: undefined });
    expect(none.status).toBe(400);

    // E-mail en panne : 503, rien n'est créé
    api.mailbox.failing = true;
    const failedEmail = freshEmail();
    const failed = await addMember(owner, { email: failedEmail, credentialsDelivery: 'EMAIL' });
    api.mailbox.failing = false;
    expect(failed.status).toBe(503);
    expect(failed.body).toMatchObject({ code: 'CREDENTIALS_EMAIL_FAILED' });
    expect(await api.prisma.user.count({ where: { email: failedEmail } })).toBe(0);

    // Identifiant déjà pris sur la plateforme : 409 sous le champ
    const taken = await addMember(owner, { email });
    expect(taken.status).toBe(409);
    expect(taken.body).toMatchObject({
      code: 'USER_IDENTIFIER_TAKEN',
      errors: [{ path: 'email', code: 'USER_EMAIL_TAKEN' }],
    });
  });

  it('DS-04 §3.1 : profil Gérant ou Marchand Lite refusé ; Comptable sans affectation ; boutique d’un autre compte refusée', async () => {
    const { account, password } = await createAccount();
    const owner = await ownerToken(account, password);
    const other = await createAccount();
    const foreignShop = await createShop(
      await ownerToken(other.account, other.password),
      'Ailleurs',
    );
    const shop = await createShop(owner, 'Ici');

    for (const code of ['PRO_GERANT', 'MARCHAND_LITE']) {
      const response = await addMember(owner, { roleId: roleIds[code] });
      expect(response.status, code).toBe(422);
      expect(response.body).toMatchObject({ code: 'TEAM_ROLE_NOT_ALLOWED' });
    }
    const staffRole = await api.prisma.role.findFirstOrThrow({ where: { code: 'COMMERCIAL' } });
    const staff = await addMember(owner, { roleId: staffRole.id });
    expect(staff.status).toBe(422);
    expect(staff.body).toMatchObject({ code: 'TEAM_ROLE_NOT_ALLOWED' });
    const unknown = await addMember(owner, { roleId: randomUUID() });
    expect(unknown.status).toBe(422);
    expect(unknown.body).toMatchObject({ code: 'ROLE_NOT_FOUND' });

    const accountant = await addMember(owner, {
      roleId: roleIds.PRO_COMPTABLE,
      subAccountIds: [shop.id],
    });
    expect(accountant.status).toBe(422);
    expect(accountant.body).toMatchObject({
      code: 'TEAM_ASSIGNMENT_NOT_ALLOWED',
      errors: [{ path: 'subAccountIds' }],
    });
    const accountantOk = await addMemberOk(owner, { roleId: roleIds.PRO_COMPTABLE });
    expect(accountantOk.subAccountIds).toEqual([]);

    const foreign = await addMember(owner, { subAccountIds: [foreignShop.id] });
    expect(foreign.status).toBe(422);
    expect(foreign.body).toMatchObject({ code: 'SUB_ACCOUNT_NOT_FOUND' });

    // Magasinier affectable (provisoire, décision n° 106)
    const warehouse = await addMemberOk(owner, {
      roleId: roleIds.PRO_MAGASINIER,
      subAccountIds: [shop.id],
    });
    expect(warehouse.subAccountIds).toEqual([shop.id]);
  });

  it('profil et affectations changés ensemble : l’ancien jeton est refusé, le nouveau suit ; version périmée 409', async () => {
    const { account, password } = await createAccount();
    const owner = await ownerToken(account, password);
    const shopA = await createShop(owner, 'Boutique A');
    const shopB = await createShop(owner, 'Boutique B');
    const member = await addMemberOk(owner, { subAccountIds: [shopA.id] });
    const login = await portalLogin(member.email!, member.password!);
    const before = login.body.accessToken!;

    const changed = await call<Member>(api, 'PUT', `/team/users/${member.id}/access`, {
      token: owner,
      body: { version: member.version, roleId: roleIds.PRO_AGENT_SAV, subAccountIds: [shopB.id] },
    });
    expect(changed.status, JSON.stringify(changed.body)).toBe(200);
    expect(changed.body).toMatchObject({
      role: { code: 'PRO_AGENT_SAV' },
      subAccountIds: [shopB.id],
      version: member.version + 1,
    });
    expect((await call(api, 'GET', '/me', { token: before })).status).toBe(401);
    const again = await portalLogin(member.email!, member.password!);
    const me = await call<{ scope: { subAccountIds: string[] } }>(api, 'GET', '/me', {
      token: again.body.accessToken,
    });
    expect(me.body.scope.subAccountIds).toEqual([shopB.id]);

    const stale = await call(api, 'PUT', `/team/users/${member.id}/access`, {
      token: owner,
      body: { version: member.version, roleId: roleIds.PRO_CONFIRMATEUR },
    });
    expect(stale.status).toBe(409);
    expect(stale.body).toMatchObject({ code: 'VERSION_CONFLICT' });

    const audit = await api.prisma.auditLog.findFirstOrThrow({
      where: { action: 'identity.user.roles_changed', targetId: member.id },
    });
    expect(audit.after).toMatchObject({
      via: 'team',
      accountId: account.id,
      roles: [{ code: 'PRO_AGENT_SAV' }],
      scopes: [
        { scopeType: 'ACCOUNT', scopeId: account.id },
        { scopeType: 'SUB_ACCOUNT', scopeId: shopB.id },
      ],
    });
  });

  it('décision n° 104 : une boutique supprimée disparaît des affectations ; la fiche s’enregistre encore', async () => {
    const { account, password } = await createAccount();
    const owner = await ownerToken(account, password);
    const shopA = await createShop(owner, 'Boutique A');
    const shopB = await createShop(owner, 'Boutique B');
    const member = await addMemberOk(owner, { subAccountIds: [shopA.id, shopB.id] });

    const removed = await call(
      api,
      'DELETE',
      `/sub-accounts/${shopB.id}?version=${shopB.version}`,
      {
        token: owner,
      },
    );
    expect(removed.status, JSON.stringify(removed.body)).toBe(204);

    // Lecture : seule la boutique active reste (gérant, personnel)
    const fiche = await call<Member>(api, 'GET', `/team/users/${member.id}`, { token: owner });
    expect(fiche.body.subAccountIds).toEqual([shopA.id]);
    const staff = await call<Member[]>(api, 'GET', `/accounts/${account.id}/team`, {
      token: superAdmin,
    });
    expect(staff.body.find((m) => m.id === member.id)?.subAccountIds).toEqual([shopA.id]);

    // Écriture avec ce que la fiche renvoie : accepté, la ligne morte est retirée du périmètre
    const changed = await call<Member>(api, 'PUT', `/team/users/${member.id}/access`, {
      token: owner,
      body: {
        version: member.version,
        roleId: roleIds.PRO_AGENT_SAV,
        subAccountIds: fiche.body.subAccountIds,
      },
    });
    expect(changed.status, JSON.stringify(changed.body)).toBe(200);
    expect(changed.body.subAccountIds).toEqual([shopA.id]);
    const scopes = await api.prisma.userScope.findMany({
      where: { userId: member.id, scopeType: 'SUB_ACCOUNT' },
    });
    expect(scopes.map((s) => s.scopeId)).toEqual([shopA.id]);

    // La boutique supprimée reste refusée si on la renvoie explicitement
    const dead = await call(api, 'PUT', `/team/users/${member.id}/access`, {
      token: owner,
      body: {
        version: changed.body.version,
        roleId: roleIds.PRO_AGENT_SAV,
        subAccountIds: [shopB.id],
      },
    });
    expect(dead.status).toBe(422);
    expect(dead.body).toMatchObject({ code: 'SUB_ACCOUNT_NOT_FOUND' });
  });

  it('profil : nom, e-mail, téléphone, langue ; jamais sans identifiant ; e-mail pris', async () => {
    const { account, password } = await createAccount();
    const owner = await ownerToken(account, password);
    const member = await addMemberOk(owner);
    const updated = await call<Member>(api, 'PATCH', `/team/users/${member.id}`, {
      token: owner,
      body: {
        version: member.version,
        displayName: 'Amel B.',
        locale: 'ar',
        phone: '+21655123456',
      },
    });
    expect(updated.status, JSON.stringify(updated.body)).toBe(200);
    expect(updated.body).toMatchObject({
      displayName: 'Amel B.',
      locale: 'ar',
      phone: '+21655123456',
      version: member.version + 1,
    });
    const noIdentifier = await call(api, 'PATCH', `/team/users/${member.id}`, {
      token: owner,
      body: { version: updated.body.version, email: null, phone: null },
    });
    expect(noIdentifier.status).toBe(422);
    expect(noIdentifier.body).toMatchObject({ code: 'USER_IDENTIFIER_REQUIRED' });
    const taken = await call(api, 'PATCH', `/team/users/${member.id}`, {
      token: owner,
      body: { version: updated.body.version, email: account.email },
    });
    expect(taken.status).toBe(409);
    expect(taken.body).toMatchObject({ code: 'USER_IDENTIFIER_TAKEN' });
    const audit = await api.prisma.auditLog.findFirstOrThrow({
      where: { action: 'identity.user.updated', targetId: member.id },
    });
    expect(audit.after).toMatchObject({ via: 'team', fields: ['displayName', 'locale', 'phone'] });
    expect(JSON.stringify(audit)).not.toContain('+21655123456');
  });

  it('nouveaux accès, désactivation, réactivation, suppression douce (identifiants libérés)', async () => {
    const { account, password } = await createAccount();
    const owner = await ownerToken(account, password);
    const member = await addMemberOk(owner);
    const first = await portalLogin(member.email!, member.password!);
    expect(first.status).toBe(200);

    // Nouveaux accès : ancien mot de passe et ancien jeton refusés
    const issued = await call<{ member: Member; password: string | null }>(
      api,
      'POST',
      `/team/users/${member.id}/credentials`,
      { token: owner, body: { version: member.version, delivery: 'COPY' } },
    );
    expect(issued.status, JSON.stringify(issued.body)).toBe(200);
    expect(issued.headers.get('cache-control')).toBe('no-store');
    expect(issued.body.password).not.toBe(member.password);
    expect((await call(api, 'GET', '/me', { token: first.body.accessToken })).status).toBe(401);
    expect((await portalLogin(member.email!, member.password!)).status).toBe(401);
    const second = await portalLogin(member.email!, issued.body.password!);
    expect(second.status).toBe(200);
    let version = issued.body.member.version;

    // Désactivé : sessions coupées, connexion refusée
    const disabled = await call<Member>(api, 'POST', `/team/users/${member.id}/disable`, {
      token: owner,
      body: { version },
    });
    expect(disabled.status, JSON.stringify(disabled.body)).toBe(200);
    expect(disabled.body.status).toBe('DISABLED');
    expect((await call(api, 'GET', '/me', { token: second.body.accessToken })).status).toBe(401);
    expect((await portalLogin(member.email!, issued.body.password!)).status).toBe(401);
    version = disabled.body.version;

    const enabled = await call<Member>(api, 'POST', `/team/users/${member.id}/enable`, {
      token: owner,
      body: { version },
    });
    expect(enabled.body.status).toBe('ACTIVE');
    expect((await portalLogin(member.email!, issued.body.password!)).status).toBe(200);
    version = enabled.body.version;

    // Supprimé : absent de la liste, e-mail réutilisable
    const deleted = await call(api, 'DELETE', `/team/users/${member.id}?version=${version}`, {
      token: owner,
    });
    expect(deleted.status).toBe(204);
    expect((await call(api, 'GET', `/team/users/${member.id}`, { token: owner })).status).toBe(404);
    const list = await call<Member[]>(api, 'GET', '/team/users', { token: owner });
    expect(list.body.map((m) => m.id)).not.toContain(member.id);
    const row = await api.prisma.user.findUniqueOrThrow({ where: { id: member.id } });
    expect(row).toMatchObject({ status: 'DISABLED', email: null, phone: null });
    expect(row.deletedAt).not.toBeNull();
    const reused = await addMemberOk(owner, { email: member.email });
    expect(reused.email).toBe(member.email);
    const event = await api.prisma.outboxEvent.findFirstOrThrow({
      where: { eventType: 'identity.team_member.deleted', aggregateId: member.id },
    });
    expect(event.aggregateVersion).toBeNull();
  });

  it('DAT §10 : jamais sur soi-même ni sur le propriétaire ; membre d’un autre compte introuvable', async () => {
    const { account, password } = await createAccount();
    const owner = await ownerToken(account, password);
    const me = await call<{ id: string }>(api, 'GET', '/me', { token: owner });
    const ownerRow = (await call<Member[]>(api, 'GET', '/team/users', { token: owner })).body[0]!;
    expect(ownerRow.id).toBe(me.body.id);
    expect(ownerRow.owner).toBe(true);

    const self = await call(api, 'POST', `/team/users/${me.body.id}/disable`, {
      token: owner,
      body: { version: ownerRow.version },
    });
    expect(self.status).toBe(403);
    expect(self.body).toMatchObject({ code: 'ACCESS_SELF_FORBIDDEN' });

    // Le propriétaire vu par un autre gérant du même compte (créé directement) : protégé
    const secondManager = await createUser(api, {
      roles: ['PRO_GERANT'],
      audience: 'MERCHANT',
      scope: { accountIds: [account.id] },
    });
    const manager2 = await tokenFor(secondManager.id);
    const protectedOwner = await call(api, 'DELETE', `/team/users/${me.body.id}?version=1`, {
      token: manager2,
    });
    expect(protectedOwner.status).toBe(403);
    expect(protectedOwner.body).toMatchObject({ code: 'TEAM_OWNER_PROTECTED' });

    const other = await createAccount();
    const otherOwner = await ownerToken(other.account, other.password);
    const stranger = await addMemberOk(otherOwner);
    const notFound = await call(api, 'GET', `/team/users/${stranger.id}`, { token: owner });
    expect(notFound.status).toBe(404);
    const notManaged = await call(api, 'PATCH', `/team/users/${stranger.id}`, {
      token: owner,
      body: { version: 1, displayName: 'Xavier' },
    });
    expect(notManaged.status).toBe(404);
  });

  it('décision n° 107 : compte Lite, équipe lisible mais gelée ; les collaborateurs se connectent encore', async () => {
    const { account, password } = await createAccount();
    const owner = await ownerToken(account, password);
    const member = await addMemberOk(owner);

    const lite = await call<Account>(api, 'PUT', `/accounts/${account.id}/offer`, {
      token: superAdmin,
      body: { offer: 'LITE', version: account.version },
    });
    expect(lite.status, JSON.stringify(lite.body)).toBe(200);
    // Le propriétaire devient Marchand Lite : sans `pro.team`, l'équipe lui est fermée (🔒 PRO)
    const liteOwner = await ownerToken(account, password);
    const closed = await call(api, 'GET', '/team/users', { token: liteOwner });
    expect(closed.status).toBe(403);
    expect(closed.body).toMatchObject({ code: 'PERMISSION_DENIED' });
    // Un gérant Pro qui aurait gardé ses droits (compte repassé en Lite) : lecture OK, écritures 409
    const keptManager = await tokenFor(
      (
        await createUser(api, {
          roles: ['PRO_GERANT'],
          audience: 'MERCHANT',
          scope: { accountIds: [account.id] },
        })
      ).id,
    );
    const readable = await call<Member[]>(api, 'GET', '/team/users', { token: keptManager });
    expect(readable.status).toBe(200);
    expect(readable.body.map((m) => m.id)).toContain(member.id);
    const frozen = await addMember(keptManager);
    expect(frozen.status).toBe(409);
    expect(frozen.body).toMatchObject({ code: 'TEAM_REQUIRES_PRO' });
    const frozenDisable = await call(api, 'POST', `/team/users/${member.id}/disable`, {
      token: keptManager,
      body: { version: member.version },
    });
    expect(frozenDisable.status).toBe(409);
    // Le collaborateur garde sa connexion (question n° 20)
    expect((await portalLogin(member.email!, member.password!)).status).toBe(200);

    // De retour en Pro : la gestion reprend
    await call(api, 'PUT', `/accounts/${account.id}/offer`, {
      token: superAdmin,
      body: { offer: 'PRO', version: lite.body.version },
    });
    const proOwner = await ownerToken(account, password);
    expect((await addMember(proOwner)).status).toBe(201);
  });

  it('un gérant Pro sans compte client dans son périmètre : 404 ACCOUNT_NOT_FOUND', async () => {
    const orphan = await tokenFor(
      (await createUser(api, { roles: ['PRO_GERANT'], audience: 'MERCHANT' })).id,
    );
    for (const path of ['/team/users', '/team/roles']) {
      const response = await call(api, 'GET', path, { token: orphan });
      expect(response.status).toBe(404);
      expect(response.body).toMatchObject({ code: 'ACCOUNT_NOT_FOUND' });
    }
    expect((await addMember(orphan)).status).toBe(404);
  });
});

describe('DS-04 §3, décision n° 106 : le personnel lit l’équipe du compte depuis la fiche', () => {
  it('GET /accounts/{id}/team : propriétaire puis collaborateurs ; hors portefeuille 404', async () => {
    const { account, password } = await createAccount();
    const owner = await ownerToken(account, password);
    const member = await addMemberOk(owner, { displayName: 'Zied' });
    const forStaff = await call<Member[]>(api, 'GET', `/accounts/${account.id}/team`, {
      token: commercialA,
    });
    expect(forStaff.status, JSON.stringify(forStaff.body)).toBe(200);
    expect(forStaff.body.map((m) => [m.owner, m.id])).toEqual([
      [true, forStaff.body[0]!.id],
      [false, member.id],
    ]);
    const outside = await call(api, 'GET', `/accounts/${account.id}/team`, { token: commercialB });
    expect(outside.status).toBe(404);
  });
});

describe('DAT §9 : écrans du compte prévenus en direct (salle du compte)', () => {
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

  it('un collaborateur ajouté arrive à l’écran du gérant ; le commercial (salle de l’agence) ne reçoit rien', async () => {
    const { account, password } = await createAccount();
    const owner = await ownerToken(account, password);
    const ownerScreen = await connect(owner);
    const commercialScreen = await connect(commercialA);
    const ownerMessages: unknown[] = [];
    const commercialMessages: unknown[] = [];
    ownerScreen.on('identity.team_member.changed', (m: unknown) => ownerMessages.push(m));
    commercialScreen.on('identity.team_member.changed', (m: unknown) => commercialMessages.push(m));

    const member = await addMemberOk(owner);
    await waitFor(
      () => ownerMessages,
      (messages) => messages.some((m) => (m as { id: string }).id === member.id),
    );
    expect(ownerMessages).toContainEqual({ id: member.id, accountId: account.id, version: 1 });
    expect(commercialMessages).toEqual([]);
  });
});
