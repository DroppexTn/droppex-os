// Test d'intégration : demande les services de développement (`pnpm infra:up`).
// Connexion, double authentification, sessions (DAT §10, §11).
import { io } from 'socket.io-client';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { IdentityFacade } from '../src/modules/identity/public/identity.facade.js';
import {
  PASSWORD,
  call,
  createBranch,
  createUser,
  login,
  resetData,
  setSetting,
  startApi,
  type TestApi,
} from './helpers.js';

const mobile = { 'x-droppex-client': 'mobile' };

interface Challenge {
  status: string;
  channel: string;
  destination: string;
  challengeToken: string;
  expiresIn: number;
}

/** Un code différent du bon. */
const otherCode = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, '0');

let api: TestApi;
beforeAll(async () => {
  api = await startApi();
});
afterAll(async () => {
  await api.close();
});
beforeEach(async () => {
  await resetData(api);
});

describe('DAT §10 connexion par mot de passe', () => {
  it('connecte un compte actif et renvoie un jeton d’accès de 10 minutes par défaut', async () => {
    const user = await createUser(api, { roles: ['CHEF_DEPOT'] });
    const response = await call(api, 'POST', '/auth/login', {
      body: { identifier: user.email, password: PASSWORD },
    });
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: 'AUTHENTICATED', expiresIn: 600 });
    expect(response.body).not.toHaveProperty('refreshToken');
    const cookie = response.headers.get('set-cookie') ?? '';
    expect(cookie).toMatch(/droppex_refresh=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Secure/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    expect(
      await api.prisma.auditLog.count({
        where: { action: 'identity.user.logged_in', targetId: user.id },
      }),
    ).toBe(1);
  });

  it('même réponse pour un identifiant inconnu, un mauvais mot de passe ou un compte coupé', async () => {
    const active = await createUser(api, { roles: ['CHEF_DEPOT'] });
    const disabled = await createUser(api, { roles: ['CHEF_DEPOT'], status: 'DISABLED' });
    const responses = await Promise.all([
      call(api, 'POST', '/auth/login', {
        body: { identifier: 'inconnu@droppex.test', password: PASSWORD },
      }),
      call(api, 'POST', '/auth/login', {
        body: { identifier: active.email, password: 'mauvais mot de passe' },
      }),
      call(api, 'POST', '/auth/login', {
        body: { identifier: disabled.email, password: PASSWORD },
      }),
    ]);
    for (const response of responses) {
      expect(response.status).toBe(401);
      expect(response.headers.get('content-type')).toMatch(/application\/problem\+json/);
      expect(response.body).toMatchObject({ code: 'AUTH_INVALID_CREDENTIALS' });
    }
  });

  it('refuse un champ inconnu (DAT §6)', async () => {
    const response = await call(api, 'POST', '/auth/login', {
      body: { identifier: 'a@b.tn', password: 'x', admin: true },
    });
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      code: 'VALIDATION_FAILED',
      errors: [{ path: '', code: 'unrecognized_keys', message: 'Champ inconnu' }],
    });
  });

  it('DAT §10 blocage progressif : bloqué après le nombre d’échecs paramétré, même avec le bon mot de passe', async () => {
    await setSetting(api, 'identity.login_max_failures', 3);
    const user = await createUser(api, { roles: ['CHEF_DEPOT'] });
    for (let i = 0; i < 3; i++) {
      const failed = await call(api, 'POST', '/auth/login', {
        body: { identifier: user.email, password: 'faux' },
      });
      expect(failed.status).toBe(401);
    }
    const locked = await call(api, 'POST', '/auth/login', {
      body: { identifier: user.email, password: PASSWORD },
    });
    expect(locked.status).toBe(429);
    expect(locked.body).toMatchObject({ code: 'AUTH_LOCKED' });
    expect(Number(locked.headers.get('retry-after'))).toBeGreaterThan(0);
  });
});

describe('DAT §10, décision n° 48 : double authentification par code e-mail', () => {
  const signIn = async (identifier: string) =>
    call<Challenge>(api, 'POST', '/auth/login', {
      body: { identifier, password: PASSWORD },
    });

  it('envoie un code par e-mail aux rôles qui l’exigent (Super Admin), puis ouvre la session', async () => {
    const user = await createUser(api, { roles: ['SUPER_ADMIN'], scope: { global: true } });
    const first = await signIn(user.email);
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ status: 'MFA_REQUIRED', channel: 'email', expiresIn: 600 });
    expect(first.body.destination).toMatch(/^t\*\*\*\w@droppex\.test$/);
    expect(first.body).not.toHaveProperty('accessToken');
    expect(api.mailbox.messages).toHaveLength(1);
    expect(api.mailbox.messages[0]).toMatchObject({
      to: user.email,
      subject: 'Votre code de connexion à Droppex OS',
    });

    const code = api.mailbox.lastCode(user.email);
    const wrong = await call(api, 'POST', '/auth/mfa/verify', {
      body: { challengeToken: first.body.challengeToken, code: otherCode(code) },
    });
    expect(wrong.status).toBe(401);
    expect(wrong.body).toMatchObject({ code: 'MFA_CODE_INVALID' });

    const verified = await call<{ accessToken: string }>(api, 'POST', '/auth/mfa/verify', {
      body: { challengeToken: first.body.challengeToken, code },
    });
    expect(verified.status).toBe(200);
    const me = await call<{ mfaRequired: boolean }>(api, 'GET', '/me', {
      token: verified.body.accessToken,
    });
    expect(me.status).toBe(200);
    expect(me.body.mfaRequired).toBe(true);
    const loggedIn = await api.prisma.auditLog.findFirstOrThrow({
      where: { action: 'identity.user.logged_in', targetId: user.id },
    });
    expect(loggedIn.after).toEqual({ method: 'password+email_code' });
  });

  it('écrit l’e-mail dans la langue de l’utilisateur', async () => {
    const user = await createUser(api, { roles: ['FINANCE'], scope: { global: true } });
    await api.prisma.user.update({ where: { id: user.id }, data: { locale: 'en' } });
    await signIn(user.email);
    expect(api.mailbox.messages[0]?.subject).toBe('Your Droppex OS sign-in code');
    expect(api.mailbox.messages[0]?.text).toContain('valid for 10 minutes');
  });

  it('un code ne sert qu’une fois, et un défi terminé ne rouvre pas de session (DAT §11)', async () => {
    const user = await createUser(api, { roles: ['SUPER_ADMIN'], scope: { global: true } });
    const first = await signIn(user.email);
    const code = api.mailbox.lastCode(user.email);
    const verify = () =>
      call(api, 'POST', '/auth/mfa/verify', {
        body: { challengeToken: first.body.challengeToken, code },
      });
    // Deux envois simultanés du bon code : une seule session
    const statuses = (await Promise.all([verify(), verify()])).map((r) => r.status).sort();
    expect(statuses).toEqual([200, 401]);
    const resend = await call(api, 'POST', '/auth/mfa/resend', {
      body: { challengeToken: first.body.challengeToken },
    });
    expect(resend.status).toBe(401);
    expect(resend.body).toMatchObject({ code: 'MFA_CHALLENGE_INVALID' });
  });

  it('le code est lié à son défi : celui d’une autre connexion est refusé', async () => {
    const user = await createUser(api, { roles: ['SUPER_ADMIN'], scope: { global: true } });
    await signIn(user.email);
    const firstCode = api.mailbox.lastCode(user.email);
    const second = await signIn(user.email);
    const secondCode = api.mailbox.lastCode(user.email);
    if (firstCode !== secondCode) {
      const response = await call(api, 'POST', '/auth/mfa/verify', {
        body: { challengeToken: second.body.challengeToken, code: firstCode },
      });
      expect(response.status).toBe(401);
    }
  });

  it('un code expiré est refusé', async () => {
    const user = await createUser(api, { roles: ['SUPER_ADMIN'], scope: { global: true } });
    const first = await signIn(user.email);
    const code = api.mailbox.lastCode(user.email);
    // Fin de validité dépassée (le défi, lui, est encore valable)
    const key = (await api.redis.client.keys('droppex:identity:mfa-code:*')).find(
      (k) => !k.endsWith(':cooldown'),
    )!;
    await api.redis.client.hset(key, 'exp', '1');
    const response = await call(api, 'POST', '/auth/mfa/verify', {
      body: { challengeToken: first.body.challengeToken, code },
    });
    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({ code: 'MFA_CODE_INVALID' });
  });

  it('Redis ne garde que l’empreinte du code ; ni code ni adresse dans l’audit', async () => {
    const user = await createUser(api, { roles: ['SUPER_ADMIN'], scope: { global: true } });
    await signIn(user.email);
    const code = api.mailbox.lastCode(user.email);
    for (const key of await api.redis.client.keys('droppex:identity:mfa-code:*')) {
      const value =
        (await api.redis.client.type(key)) === 'hash'
          ? JSON.stringify(await api.redis.client.hgetall(key))
          : String(await api.redis.client.get(key));
      expect(value).not.toContain(code);
    }
    const audit = await api.prisma.auditLog.findMany({ where: { targetId: user.id } });
    expect(audit.map((a) => a.action)).toContain('identity.user.mfa_code_sent');
    const text = JSON.stringify(audit);
    expect(text).not.toContain(code);
    expect(text).not.toContain(user.email);
  });

  it('bloque après le nombre d’essais paramétré, et le code en cours ne vaut plus rien', async () => {
    await setSetting(api, 'identity.mfa_max_attempts', 3);
    const user = await createUser(api, { roles: ['SUPER_ADMIN'], scope: { global: true } });
    const first = await signIn(user.email);
    const code = api.mailbox.lastCode(user.email);
    for (let i = 0; i < 3; i++) {
      const failed = await call(api, 'POST', '/auth/mfa/verify', {
        body: { challengeToken: first.body.challengeToken, code: otherCode(code) },
      });
      expect(failed.status).toBe(401);
    }
    const blocked = await call(api, 'POST', '/auth/mfa/verify', {
      body: { challengeToken: first.body.challengeToken, code },
    });
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(0);
    await api.redis.client.del(...(await api.redis.client.keys('droppex:limit:mfa:*')));
    const afterUnblock = await call(api, 'POST', '/auth/mfa/verify', {
      body: { challengeToken: first.body.challengeToken, code },
    });
    expect(afterUnblock.status).toBe(401);
  });

  it('renvoi : délai respecté, nouveau code, l’ancien ne vaut plus rien', async () => {
    const user = await createUser(api, { roles: ['SUPER_ADMIN'], scope: { global: true } });
    const first = await signIn(user.email);
    const oldCode = api.mailbox.lastCode(user.email);
    const resend = () =>
      call<{ channel: string; destination: string }>(api, 'POST', '/auth/mfa/resend', {
        body: { challengeToken: first.body.challengeToken },
      });

    const tooSoon = await resend();
    expect(tooSoon.status).toBe(429);
    expect(tooSoon.body).toMatchObject({ code: 'MFA_RESEND_TOO_SOON' });
    expect(Number(tooSoon.headers.get('retry-after'))).toBeGreaterThan(0);

    // Délai écoulé
    for (const key of await api.redis.client.keys('droppex:identity:mfa-code:*:cooldown'))
      await api.redis.client.del(key);
    const again = await resend();
    expect(again.status).toBe(200);
    expect(again.body).toEqual({ channel: 'email', destination: first.body.destination });
    expect(api.mailbox.messages).toHaveLength(2);
    const newCode = api.mailbox.lastCode(user.email);

    if (newCode !== oldCode) {
      const old = await call(api, 'POST', '/auth/mfa/verify', {
        body: { challengeToken: first.body.challengeToken, code: oldCode },
      });
      expect(old.status).toBe(401);
    }
    const ok = await call(api, 'POST', '/auth/mfa/verify', {
      body: { challengeToken: first.body.challengeToken, code: newCode },
    });
    expect(ok.status).toBe(200);
  });

  it('plafonne le nombre d’envois par défi', async () => {
    await setSetting(api, 'identity.mfa_max_sends', 2);
    const user = await createUser(api, { roles: ['SUPER_ADMIN'], scope: { global: true } });
    const first = await signIn(user.email);
    const resend = async () => {
      for (const key of await api.redis.client.keys('droppex:identity:mfa-code:*:cooldown'))
        await api.redis.client.del(key);
      return call(api, 'POST', '/auth/mfa/resend', {
        body: { challengeToken: first.body.challengeToken },
      });
    };
    expect((await resend()).status).toBe(200);
    const capped = await resend();
    expect(capped.status).toBe(429);
    expect(capped.body).toMatchObject({ code: 'RATE_LIMITED' });
    expect(api.mailbox.messages).toHaveLength(2);
  });

  it('serveur e-mail en panne : 503, aucun jeton, et un nouvel essai est permis', async () => {
    const user = await createUser(api, { roles: ['SUPER_ADMIN'], scope: { global: true } });
    api.mailbox.failing = true;
    const failed = await signIn(user.email);
    expect(failed.status).toBe(503);
    expect(failed.body).toMatchObject({ code: 'MFA_DELIVERY_FAILED' });
    expect(failed.body).not.toHaveProperty('challengeToken');
    expect(failed.body).not.toHaveProperty('accessToken');

    api.mailbox.failing = false;
    const retried = await signIn(user.email);
    expect(retried.status).toBe(200);
    expect(retried.body.status).toBe('MFA_REQUIRED');
  });

  it('compte sans adresse e-mail : refusé avec MFA_EMAIL_MISSING', async () => {
    const user = await createUser(api, {
      roles: ['SUPER_ADMIN'],
      scope: { global: true },
      phoneOnly: true,
    });
    const response = await signIn(user.email);
    expect(response.status).toBe(403);
    expect(response.body).toMatchObject({ code: 'MFA_EMAIL_MISSING' });
    expect(api.mailbox.messages).toHaveLength(0);
  });

  it('les autres rôles se connectent sans code', async () => {
    const user = await createUser(api, { roles: ['CHEF_DEPOT'] });
    expect((await signIn(user.email)).body.status).toBe('AUTHENTICATED');
    expect(api.mailbox.messages).toHaveLength(0);
  });

  it('un jeton de défi ne sert pas de jeton d’accès', async () => {
    const user = await createUser(api, { roles: ['SUPER_ADMIN'], scope: { global: true } });
    const first = await signIn(user.email);
    expect((await call(api, 'GET', '/me', { token: first.body.challengeToken })).status).toBe(401);
  });

  it('l’ancienne route d’enrôlement TOTP n’existe plus', async () => {
    expect((await call(api, 'POST', '/auth/mfa/enroll', { body: {} })).status).toBe(404);
  });
});

describe('décision n° 49 : double authentification selon le rôle ou choisie à la création', () => {
  const signIn = async (identifier: string) =>
    call<Challenge & { accessToken?: string }>(api, 'POST', '/auth/login', {
      body: { identifier, password: PASSWORD },
    });
  const me = (token: string) =>
    call<{ mfaRequired: boolean; mfaPolicy: string }>(api, 'GET', '/me', { token });
  const setRole = async (userId: string, code: string) => {
    const role = await api.prisma.role.findUniqueOrThrow({ where: { code } });
    await api.prisma.userRole.deleteMany({ where: { userId } });
    await api.prisma.userRole.create({ data: { userId, roleId: role.id } });
  };

  it('désactivée à la création : un Super Admin se connecte sans code', async () => {
    const user = await createUser(api, {
      roles: ['SUPER_ADMIN'],
      scope: { global: true },
      mfaPolicy: 'DISABLED',
    });
    const response = await signIn(user.email);
    expect(response.body.status).toBe('AUTHENTICATED');
    expect(api.mailbox.messages).toHaveLength(0);
    expect((await me(response.body.accessToken!)).body).toMatchObject({
      mfaRequired: false,
      mfaPolicy: 'DISABLED',
    });
  });

  it('activée à la création : un Chef Dépôt reçoit un code', async () => {
    const user = await createUser(api, { roles: ['CHEF_DEPOT'], mfaPolicy: 'ENABLED' });
    const first = await signIn(user.email);
    expect(first.body.status).toBe('MFA_REQUIRED');
    const verified = await call<{ accessToken: string }>(api, 'POST', '/auth/mfa/verify', {
      body: { challengeToken: first.body.challengeToken, code: api.mailbox.lastCode(user.email) },
    });
    expect(verified.status).toBe(200);
    expect((await me(verified.body.accessToken)).body).toMatchObject({
      mfaRequired: true,
      mfaPolicy: 'ENABLED',
    });
  });

  it('selon le rôle (par défaut) : suit le rôle actuel', async () => {
    const user = await createUser(api, { roles: ['CHEF_DEPOT'] });
    expect((await signIn(user.email)).body.status).toBe('AUTHENTICATED');
    await setRole(user.id, 'SUPER_ADMIN');
    expect((await signIn(user.email)).body.status).toBe('MFA_REQUIRED');
  });

  it('un choix fait à la création est gardé quand le rôle change', async () => {
    const disabled = await createUser(api, {
      roles: ['SUPER_ADMIN'],
      scope: { global: true },
      mfaPolicy: 'DISABLED',
    });
    await setRole(disabled.id, 'FINANCE');
    expect((await signIn(disabled.email)).body.status).toBe('AUTHENTICATED');

    const enabled = await createUser(api, { roles: ['FINANCE'], mfaPolicy: 'ENABLED' });
    await setRole(enabled.id, 'CHEF_DEPOT');
    expect((await signIn(enabled.email)).body.status).toBe('MFA_REQUIRED');
  });
});

describe('DAT §10 jetons de renouvellement', () => {
  async function mobileLogin(email: string) {
    const response = await call<{ accessToken: string; refreshToken: string }>(
      api,
      'POST',
      '/auth/login',
      {
        body: { identifier: email, password: PASSWORD },
        headers: mobile,
      },
    );
    expect(response.body.refreshToken).toBeTruthy();
    return response.body;
  }

  it('change le jeton de renouvellement à chaque usage', async () => {
    const user = await createUser(api, { roles: ['CHEF_DEPOT'] });
    const first = await mobileLogin(user.email);
    const second = await call<{ refreshToken: string; accessToken: string }>(
      api,
      'POST',
      '/auth/refresh',
      {
        body: { refreshToken: first.refreshToken },
        headers: mobile,
      },
    );
    expect(second.status).toBe(200);
    expect(second.body.refreshToken).not.toBe(first.refreshToken);
    expect((await call(api, 'GET', '/me', { token: second.body.accessToken })).status).toBe(200);
  });

  it('la réutilisation d’un ancien jeton révoque toute la session, jetons d’accès compris', async () => {
    const user = await createUser(api, { roles: ['CHEF_DEPOT'] });
    const first = await mobileLogin(user.email);
    const second = await call<{ refreshToken: string; accessToken: string }>(
      api,
      'POST',
      '/auth/refresh',
      {
        body: { refreshToken: first.refreshToken },
        headers: mobile,
      },
    );
    const reuse = await call(api, 'POST', '/auth/refresh', {
      body: { refreshToken: first.refreshToken },
      headers: mobile,
    });
    expect(reuse.status).toBe(401);
    expect(reuse.body).toMatchObject({ code: 'SESSION_REVOKED' });
    // Le jeton légitime suivant est révoqué aussi, et le jeton d'accès émis avec lui est refusé
    const next = await call(api, 'POST', '/auth/refresh', {
      body: { refreshToken: second.body.refreshToken },
      headers: mobile,
    });
    expect(next.status).toBe(401);
    expect((await call(api, 'GET', '/me', { token: second.body.accessToken })).status).toBe(401);
  });

  it('sur le web, le renouvellement lit le cookie HttpOnly', async () => {
    const user = await createUser(api, { roles: ['CHEF_DEPOT'] });
    const loginResponse = await call(api, 'POST', '/auth/login', {
      body: { identifier: user.email, password: PASSWORD },
    });
    const cookie = (loginResponse.headers.get('set-cookie') ?? '').split(';')[0]!;
    const refreshed = await call(api, 'POST', '/auth/refresh', { headers: { cookie } });
    expect(refreshed.status).toBe(200);
    expect(refreshed.headers.get('set-cookie')).toMatch(/droppex_refresh=/);
  });

  it('la déconnexion coupe la session et son jeton d’accès', async () => {
    const user = await createUser(api, { roles: ['CHEF_DEPOT'] });
    const session = await mobileLogin(user.email);
    expect((await call(api, 'POST', '/auth/logout', { token: session.accessToken })).status).toBe(
      204,
    );
    expect((await call(api, 'GET', '/me', { token: session.accessToken })).status).toBe(401);
    expect(
      (
        await call(api, 'POST', '/auth/refresh', {
          body: { refreshToken: session.refreshToken },
          headers: mobile,
        })
      ).status,
    ).toBe(401);
  });

  it('DAT §10 désactiver le compte coupe ses sessions et ses jetons d’accès', async () => {
    const user = await createUser(api, { roles: ['CHEF_DEPOT'] });
    const session = await mobileLogin(user.email);
    await api.app.get(IdentityFacade).disableUser(user.id);
    expect((await call(api, 'GET', '/me', { token: session.accessToken })).status).toBe(401);
    expect(
      (
        await call(api, 'POST', '/auth/refresh', {
          body: { refreshToken: session.refreshToken },
          headers: mobile,
        })
      ).status,
    ).toBe(401);
  });

  it('DAT §10 un changement de droits invalide aussitôt les jetons d’accès émis avant', async () => {
    const user = await createUser(api, { roles: ['CHEF_DEPOT'] });
    const token = await login(api, user.email);
    await api.prisma.user.update({
      where: { id: user.id },
      data: { authVersion: { increment: 1 } },
    });
    await api.redis.client.del(`droppex:identity:rights:${user.id}`);
    expect((await call(api, 'GET', '/me', { token })).status).toBe(401);
  });
});

describe('GET /me', () => {
  it('renvoie profil, droits effectifs et périmètres, sans le secret ni l’empreinte du mot de passe', async () => {
    const branchId = await createBranch(api, 'T_ME');
    const user = await createUser(api, {
      roles: ['MAGASINIER', 'CAISSIER_AGENCE'],
      scope: { branchIds: [branchId] },
    });
    const me = await call<Record<string, unknown>>(api, 'GET', '/me', {
      token: await login(api, user.email),
    });
    expect(me.status).toBe(200);
    // Fusion : le niveau le plus fort des deux rôles (DAT §10)
    expect(me.body.permissions).toMatchObject({
      'ops.dock': 'WRITE',
      'ops.debrief.financial': 'WRITE',
      'ops.runsheet': 'READ',
    });
    expect(me.body.scope).toMatchObject({ global: false, branchIds: [branchId] });
    expect(JSON.stringify(me.body)).not.toMatch(/passwordHash|mfaSecret/);
  });

  it('refuse une requête sans jeton (problem+json)', async () => {
    const response = await call(api, 'GET', '/me');
    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({ code: 'AUTH_REQUIRED', status: 401 });
  });
});

describe('DAT §9 temps réel', () => {
  it('accepte un jeton d’accès valide et place la connexion dans ses salles d’agence', async () => {
    const branchId = await createBranch(api, 'T_RT');
    const user = await createUser(api, {
      roles: ['CHEF_DEPOT'],
      scope: { branchIds: [branchId] },
    });
    const token = await login(api, user.email);
    const socket = io(api.origin, {
      transports: ['websocket'],
      auth: { token },
      reconnection: false,
    });
    await new Promise<void>((resolve, reject) => {
      socket.once('connect', () => resolve());
      socket.once('connect_error', reject);
    });
    socket.disconnect();

    const refused = io(api.origin, {
      transports: ['websocket'],
      auth: { token: 'faux' },
      reconnection: false,
    });
    const error = await new Promise<Error>((resolve) => refused.once('connect_error', resolve));
    expect(error.message).toBe('AUTH_REQUIRED');
    refused.disconnect();
  });
});

describe('DAT §10 changement de mot de passe', () => {
  it('refuse un mot de passe actuel faux (401) ou un nouveau mot de passe trop faible (422)', async () => {
    const user = await createUser(api, { roles: ['CHEF_DEPOT'] });
    const token = await login(api, user.email);
    const wrong = await call(api, 'POST', '/auth/password', {
      token,
      body: { currentPassword: 'faux', newPassword: 'Une autre phrase de passe 2026' },
    });
    expect(wrong.status).toBe(401);
    const weak = await call(api, 'POST', '/auth/password', {
      token,
      body: { currentPassword: PASSWORD, newPassword: 'court' },
    });
    expect(weak.status).toBe(422);
    expect(weak.body).toMatchObject({
      code: 'PASSWORD_POLICY_VIOLATED',
      errors: [{ path: 'newPassword', code: 'TOO_SHORT', message: 'Mot de passe trop court' }],
    });
  });

  it('change le mot de passe et coupe toutes les sessions', async () => {
    const user = await createUser(api, { roles: ['CHEF_DEPOT'] });
    const other = await call<{ refreshToken: string }>(api, 'POST', '/auth/login', {
      body: { identifier: user.email, password: PASSWORD },
      headers: mobile,
    });
    const token = await login(api, user.email);
    const newPassword = 'Une autre phrase de passe 2026';
    const changed = await call(api, 'POST', '/auth/password', {
      token,
      body: { currentPassword: PASSWORD, newPassword },
    });
    expect(changed.status).toBe(204);
    expect((await call(api, 'GET', '/me', { token })).status).toBe(401);
    expect(
      (
        await call(api, 'POST', '/auth/refresh', {
          body: { refreshToken: other.body.refreshToken },
          headers: mobile,
        })
      ).status,
    ).toBe(401);
    const relogin = await call(api, 'POST', '/auth/login', {
      body: { identifier: user.email, password: newPassword },
    });
    expect(relogin.status).toBe(200);
    expect(
      await api.prisma.auditLog.count({
        where: { action: 'identity.user.password_changed', targetId: user.id },
      }),
    ).toBe(1);
  });
});

describe('décision n° 45 : langues', () => {
  it('traduit le titre des erreurs selon Accept-Language, le code restant le même', async () => {
    const fr = await call(api, 'GET', '/me');
    expect(fr.body).toMatchObject({ code: 'AUTH_REQUIRED', title: 'Authentification requise' });
    expect(fr.headers.get('content-language')).toBe('fr');

    const en = await call(api, 'GET', '/me', { headers: { 'accept-language': 'en-US,en;q=0.9' } });
    expect(en.body).toMatchObject({ code: 'AUTH_REQUIRED', title: 'Authentication required' });
    expect(en.headers.get('content-language')).toBe('en');

    const ar = await call(api, 'GET', '/me', { headers: { 'accept-language': 'ar' } });
    expect(ar.body).toMatchObject({ code: 'AUTH_REQUIRED', title: 'يلزم تسجيل الدخول' });

    const unknown = await call(api, 'GET', '/me', { headers: { 'accept-language': 'de' } });
    expect(unknown.body).toMatchObject({ title: 'Authentification requise' });
  });

  it('traduit aussi les détails de validation', async () => {
    const response = await call(api, 'POST', '/auth/login', {
      body: { identifier: 'a@b.tn', password: 'x', admin: true },
      headers: { 'accept-language': 'en' },
    });
    expect(response.body).toMatchObject({
      title: 'Invalid request',
      errors: [{ path: '', code: 'unrecognized_keys', message: 'Unknown field' }],
    });
  });

  it('mémorise la langue dans le profil (fr par défaut) et refuse une langue inconnue', async () => {
    const user = await createUser(api, { roles: ['CHEF_DEPOT'] });
    const token = await login(api, user.email);
    expect((await call<{ locale: string }>(api, 'GET', '/me', { token })).body.locale).toBe('fr');
    expect((await call(api, 'PATCH', '/me/locale', { token, body: { locale: 'en' } })).status).toBe(
      204,
    );
    expect((await call<{ locale: string }>(api, 'GET', '/me', { token })).body.locale).toBe('en');
    const invalid = await call(api, 'PATCH', '/me/locale', { token, body: { locale: 'de' } });
    expect(invalid.status).toBe(400);
    expect(
      await api.prisma.auditLog.count({
        where: { action: 'identity.user.locale_changed', targetId: user.id },
      }),
    ).toBe(1);
  });
});

describe('décision n° 52 : back-office réservé au personnel', () => {
  const backoffice = { 'x-droppex-client': 'backoffice' };
  const signIn = (email: string, headers: Record<string, string> = {}) =>
    call<Challenge>(api, 'POST', '/auth/login', {
      body: { identifier: email, password: PASSWORD },
      headers,
    });
  /** `nom=valeur` du cookie posé par la réponse */
  const cookieOf = (response: { headers: Headers }) =>
    (response.headers.get('set-cookie') ?? '').split(';')[0]!;

  it('le personnel se connecte au back-office avec un cookie de session à part', async () => {
    const user = await createUser(api, { roles: ['CHEF_DEPOT'] });
    const response = await signIn(user.email, backoffice);
    expect(response.status).toBe(200);
    const cookie = cookieOf(response);
    expect(cookie).toMatch(/^droppex_backoffice_refresh=/);

    // Le cookie du portail n'est pas lu par le back-office, et inversement
    const refreshed = await call(api, 'POST', '/auth/refresh', {
      headers: { ...backoffice, cookie },
    });
    expect(refreshed.status).toBe(200);
    expect(cookieOf(refreshed)).toMatch(/^droppex_backoffice_refresh=/);
    const asPortal = await call(api, 'POST', '/auth/refresh', { headers: { cookie } });
    expect(asPortal.status).toBe(401);
  });

  it('refuse un compte livreur au back-office, sans envoyer de code ; le portail reste ouvert', async () => {
    const driver = await createUser(api, { roles: ['LIVREUR'], audience: 'DRIVER' });
    const refused = await signIn(driver.email, backoffice);
    expect(refused.status).toBe(403);
    expect(refused.body).toMatchObject({ code: 'AUTH_STAFF_ONLY' });
    expect(refused.headers.get('set-cookie')).toBeNull();
    expect(api.mailbox.messages).toHaveLength(0);
    const audit = await api.prisma.auditLog.findFirst({
      where: { action: 'identity.user.login_failed', targetId: driver.id },
    });
    expect(audit?.after).toMatchObject({ reason: 'AUDIENCE_NOT_ALLOWED', app: 'backoffice' });

    expect((await signIn(driver.email)).status).toBe(200);
  });

  it('refuse le code de vérification présenté par le back-office pour un compte non STAFF', async () => {
    const driver = await createUser(api, {
      roles: ['LIVREUR'],
      audience: 'DRIVER',
      mfaPolicy: 'ENABLED',
    });
    const first = await signIn(driver.email);
    expect(first.body).toMatchObject({ status: 'MFA_REQUIRED' });
    const code = api.mailbox.lastCode(driver.email);
    const body = { challengeToken: first.body.challengeToken, code };

    const refused = await call(api, 'POST', '/auth/mfa/verify', { body, headers: backoffice });
    expect(refused.status).toBe(403);
    expect(refused.body).toMatchObject({ code: 'AUTH_STAFF_ONLY' });
    // Le code n'a pas été consommé : l'application d'origine termine la connexion
    expect((await call(api, 'POST', '/auth/mfa/verify', { body })).status).toBe(200);
  });

  it('un jeton de renouvellement d’un compte non STAFF présenté au back-office coupe la session', async () => {
    const driver = await createUser(api, { roles: ['LIVREUR'], audience: 'DRIVER' });
    const session = await signIn(driver.email);
    const token = cookieOf(session).split('=')[1]!;

    const refused = await call(api, 'POST', '/auth/refresh', {
      headers: { ...backoffice, cookie: `droppex_backoffice_refresh=${token}` },
    });
    expect(refused.status).toBe(403);
    expect(refused.body).toMatchObject({ code: 'AUTH_STAFF_ONLY' });
    expect(refused.headers.get('set-cookie')).toMatch(/droppex_backoffice_refresh=;/);

    const accessToken = (session.body as unknown as { accessToken: string }).accessToken;
    expect((await call(api, 'GET', '/me', { token: accessToken })).status).toBe(401);
  });
});
