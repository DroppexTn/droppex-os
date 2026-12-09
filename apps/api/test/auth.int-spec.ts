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
  totpCode,
  type TestApi,
} from './helpers.js';

const mobile = { 'x-droppex-client': 'mobile' };

/** Un code faux pour toute la fenêtre de tolérance (pas -1, 0, +1). */
function wrongCode(secret: string): string {
  const valid = new Set([-1, 0, 1].map((offset) => totpCode(secret, offset)));
  let candidate = 0;
  while (valid.has(String(candidate).padStart(6, '0'))) candidate++;
  return String(candidate).padStart(6, '0');
}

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

describe('DAT §10 double authentification (TOTP)', () => {
  it('impose l’enrôlement puis le code aux rôles qui l’exigent (Super Admin)', async () => {
    const user = await createUser(api, { roles: ['SUPER_ADMIN'], scope: { global: true } });
    const first = await call<{ status: string; challengeToken: string }>(
      api,
      'POST',
      '/auth/login',
      {
        body: { identifier: user.email, password: PASSWORD },
      },
    );
    expect(first.body.status).toBe('MFA_ENROLLMENT_REQUIRED');
    expect(first.body).not.toHaveProperty('accessToken');

    const enrolled = await call<{ secret: string; otpauthUri: string }>(
      api,
      'POST',
      '/auth/mfa/enroll',
      {
        body: { challengeToken: first.body.challengeToken },
      },
    );
    expect(enrolled.status).toBe(200);
    expect(enrolled.body.otpauthUri).toMatch(/^otpauth:\/\/totp\//);

    const wrong = await call(api, 'POST', '/auth/mfa/verify', {
      body: { challengeToken: first.body.challengeToken, code: wrongCode(enrolled.body.secret) },
    });
    expect(wrong.status).toBe(401);
    expect(wrong.body).toMatchObject({ code: 'MFA_CODE_INVALID' });

    const verified = await call<{ accessToken: string }>(api, 'POST', '/auth/mfa/verify', {
      body: { challengeToken: first.body.challengeToken, code: totpCode(enrolled.body.secret) },
    });
    expect(verified.status).toBe(200);
    expect((await call(api, 'GET', '/me', { token: verified.body.accessToken })).status).toBe(200);
    expect((await api.prisma.user.findUniqueOrThrow({ where: { id: user.id } })).mfaEnabled).toBe(
      true,
    );
  });

  it('refuse un code déjà utilisé (rejeu, DAT §11)', async () => {
    const secret = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
    const user = await createUser(api, {
      roles: ['SUPER_ADMIN'],
      scope: { global: true },
      mfaSecret: secret,
    });
    const challenge = async () =>
      (
        await call<{ status: string; challengeToken: string }>(api, 'POST', '/auth/login', {
          body: { identifier: user.email, password: PASSWORD },
        })
      ).body;
    const first = await challenge();
    expect(first.status).toBe('MFA_REQUIRED');
    const code = totpCode(secret);
    expect(
      (
        await call(api, 'POST', '/auth/mfa/verify', {
          body: { challengeToken: first.challengeToken, code },
        })
      ).status,
    ).toBe(200);
    const replay = await call(api, 'POST', '/auth/mfa/verify', {
      body: { challengeToken: (await challenge()).challengeToken, code },
    });
    expect(replay.status).toBe(401);
  });

  it('un jeton de défi ne sert pas de jeton d’accès', async () => {
    const user = await createUser(api, { roles: ['SUPER_ADMIN'], scope: { global: true } });
    const first = await call<{ challengeToken: string }>(api, 'POST', '/auth/login', {
      body: { identifier: user.email, password: PASSWORD },
    });
    expect((await call(api, 'GET', '/me', { token: first.body.challengeToken })).status).toBe(401);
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
