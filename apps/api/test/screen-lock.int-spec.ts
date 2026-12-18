// Test d'intégration : demande les services de développement (`pnpm infra:up`).
// Verrouillage de l'écran par PIN personnel de 4 chiffres (décision n° 101).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  PASSWORD,
  call,
  createUser,
  login,
  resetData,
  setSetting,
  startApi,
  type TestApi,
} from './helpers.js';

const mobile = { 'x-droppex-client': 'mobile' };
const PIN = '4827';

interface ScreenLock {
  enabled: boolean;
  idleMinutes: number | null;
  locked: boolean;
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

async function screenLockOf(token: string): Promise<ScreenLock> {
  const me = await call<{ screenLock: ScreenLock }>(api, 'GET', '/me', { token });
  expect(me.status).toBe(200);
  return me.body.screenLock;
}

async function enable(token: string, pin = PIN) {
  return call(api, 'PUT', '/me/screen-lock', {
    token,
    body: { currentPassword: PASSWORD, pin },
  });
}

/** Connexion « mobile » : le jeton de renouvellement revient dans le corps. */
async function mobileLogin(email: string) {
  const response = await call<{ accessToken: string; refreshToken: string }>(
    api,
    'POST',
    '/auth/login',
    { headers: mobile, body: { identifier: email, password: PASSWORD } },
  );
  expect(response.status).toBe(200);
  return response.body;
}

describe('Décision 101 : réglage du verrouillage de l’écran', () => {
  it('désactivé par défaut', async () => {
    const user = await createUser(api, { roles: ['CHEF_DEPOT'] });
    const token = await login(api, user.email);
    expect(await screenLockOf(token)).toEqual({ enabled: false, idleMinutes: null, locked: false });
  });

  it('activer demande le mot de passe actuel (422, pas 401) puis enregistre le PIN haché', async () => {
    const user = await createUser(api, { roles: ['CHEF_DEPOT'] });
    const token = await login(api, user.email);

    const wrong = await call(api, 'PUT', '/me/screen-lock', {
      token,
      body: { currentPassword: 'pas le bon', pin: PIN },
    });
    expect(wrong.status).toBe(422);
    expect(wrong.body).toMatchObject({
      code: 'CURRENT_PASSWORD_INVALID',
      errors: [{ path: 'currentPassword', code: 'CURRENT_PASSWORD_INVALID' }],
    });

    expect((await enable(token)).status).toBe(204);
    expect(await screenLockOf(token)).toEqual({ enabled: true, idleMinutes: null, locked: false });
    const saved = await api.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(saved.pinHash).toMatch(/^\$argon2id\$/);
    expect(saved.pinHash).not.toContain(PIN);
    const audit = await api.prisma.auditLog.findMany({
      where: { targetId: user.id, action: { startsWith: 'identity.user.' } },
      select: { action: true, after: true },
    });
    expect(audit.map((a) => a.action)).toContain('identity.user.screen_lock_enabled');
    expect(JSON.stringify(audit)).not.toContain(PIN);

    // Changer le PIN : même route, audit à part
    expect((await enable(token, '7391')).status).toBe(204);
    expect(
      await api.prisma.auditLog.count({
        where: { targetId: user.id, action: 'identity.user.pin_changed' },
      }),
    ).toBe(1);
  });

  it('mot de passe faux répété : blocage progressif (429) comme le changement de mot de passe', async () => {
    const user = await createUser(api, { roles: ['CHEF_DEPOT'] });
    const token = await login(api, user.email);
    for (let i = 0; i < 5; i += 1) {
      const response = await call(api, 'PUT', '/me/screen-lock', {
        token,
        body: { currentPassword: 'pas le bon', pin: PIN },
      });
      expect(response.status).toBe(422);
    }
    const locked = await enable(token);
    expect(locked.status).toBe(429);
    expect(locked.body).toMatchObject({ code: 'AUTH_LOCKED' });
  });

  it('PIN de 4 chiffres seulement, au choix de la personne (même 0000 ou 1234)', async () => {
    const user = await createUser(api, { roles: ['CHEF_DEPOT'] });
    const token = await login(api, user.email);
    expect((await enable(token, '123')).status).toBe(400);
    expect((await enable(token, '12a4')).status).toBe(400);
    for (const pin of ['0000', '1234', '9876']) {
      expect((await enable(token, pin)).status).toBe(204);
    }
  });

  it('délai d’inactivité : 5, 15, 30 min ou jamais, seulement une fois activé', async () => {
    const user = await createUser(api, { roles: ['CHEF_DEPOT'] });
    const token = await login(api, user.email);
    const before = await call(api, 'PATCH', '/me/screen-lock', {
      token,
      body: { idleMinutes: 15 },
    });
    expect(before.status).toBe(422);
    expect(before.body).toMatchObject({ code: 'SCREEN_LOCK_NOT_ENABLED' });

    await enable(token);
    expect(
      (await call(api, 'PATCH', '/me/screen-lock', { token, body: { idleMinutes: 10 } })).status,
    ).toBe(400);
    expect(
      (await call(api, 'PATCH', '/me/screen-lock', { token, body: { idleMinutes: 15 } })).status,
    ).toBe(204);
    expect((await screenLockOf(token)).idleMinutes).toBe(15);
    expect(
      (await call(api, 'PATCH', '/me/screen-lock', { token, body: { idleMinutes: null } })).status,
    ).toBe(204);
    expect((await screenLockOf(token)).idleMinutes).toBeNull();
  });

  it('désactiver demande le mot de passe, garde le PIN (AV-06) et lève le verrou', async () => {
    const user = await createUser(api, { roles: ['CHEF_DEPOT'] });
    const token = await login(api, user.email);
    await enable(token);
    await call(api, 'PATCH', '/me/screen-lock', { token, body: { idleMinutes: 5 } });
    await call(api, 'POST', '/me/screen-lock/lock', { token });

    const wrong = await call(api, 'POST', '/me/screen-lock/disable', {
      token,
      body: { currentPassword: 'pas le bon' },
    });
    expect(wrong.status).toBe(422);

    const response = await call(api, 'POST', '/me/screen-lock/disable', {
      token,
      body: { currentPassword: PASSWORD },
    });
    expect(response.status).toBe(204);
    expect(await screenLockOf(token)).toEqual({ enabled: false, idleMinutes: null, locked: false });
    const saved = await api.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(saved.pinHash).not.toBeNull();
    expect(
      await api.prisma.auditLog.count({
        where: { targetId: user.id, action: 'identity.user.screen_lock_disabled' },
      }),
    ).toBe(1);
  });

  it('ouvert à tous les publics : un marchand règle aussi son verrouillage', async () => {
    const user = await createUser(api, { roles: ['MARCHAND_LITE'], audience: 'MERCHANT' });
    const token = await login(api, user.email);
    expect((await enable(token)).status).toBe(204);
    expect((await screenLockOf(token)).enabled).toBe(true);
  });
});

describe('Décision 101 : verrouiller et déverrouiller', () => {
  it('verrouiller sans l’avoir activé : 422', async () => {
    const user = await createUser(api, { roles: ['CHEF_DEPOT'] });
    const token = await login(api, user.email);
    const response = await call(api, 'POST', '/me/screen-lock/lock', { token });
    expect(response.status).toBe(422);
    expect(response.body).toMatchObject({ code: 'SCREEN_LOCK_NOT_ENABLED' });
  });

  it('le verrou suit la session, pas les autres connexions, et ne bloque aucune route', async () => {
    const user = await createUser(api, { roles: ['CHEF_DEPOT'] });
    const token = await login(api, user.email);
    const other = await login(api, user.email);
    await enable(token);

    expect((await call(api, 'POST', '/me/screen-lock/lock', { token })).status).toBe(204);
    expect((await screenLockOf(token)).locked).toBe(true);
    expect((await screenLockOf(other)).locked).toBe(false);
    // Verrou d'écran seulement : les autres routes répondent comme avant
    expect((await call(api, 'GET', '/circuits', { token })).status).toBe(200);
    expect((await call(api, 'PATCH', '/me/locale', { token, body: { locale: 'en' } })).status).toBe(
      204,
    );

    expect(
      (await call(api, 'POST', '/me/screen-lock/unlock', { token, body: { pin: PIN } })).status,
    ).toBe(204);
    expect((await screenLockOf(token)).locked).toBe(false);
  });

  it('PIN faux : essais restants décomptés, un PIN juste remet le compteur à zéro', async () => {
    const user = await createUser(api, { roles: ['CHEF_DEPOT'] });
    const token = await login(api, user.email);
    await enable(token);
    await call(api, 'POST', '/me/screen-lock/lock', { token });

    for (const remaining of [4, 3]) {
      const response = await call(api, 'POST', '/me/screen-lock/unlock', {
        token,
        body: { pin: '1111' },
      });
      expect(response.status).toBe(422);
      expect(response.body).toMatchObject({
        code: 'SCREEN_LOCK_PIN_INVALID',
        remainingAttempts: remaining,
      });
    }
    expect((await screenLockOf(token)).locked).toBe(true);
    expect(
      (await call(api, 'POST', '/me/screen-lock/unlock', { token, body: { pin: PIN } })).status,
    ).toBe(204);
    const saved = await api.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(saved.pinAttempts).toBe(0);
  });

  it('au dernier PIN faux (paramètre), la session est fermée : 403 puis renouvellement refusé', async () => {
    await setSetting(api, 'identity.screen_lock_max_attempts', 3);
    const user = await createUser(api, { roles: ['CHEF_DEPOT'] });
    const session = await mobileLogin(user.email);
    const token = session.accessToken;
    await enable(token);
    await call(api, 'POST', '/me/screen-lock/lock', { token });

    const attempts = [];
    for (let i = 0; i < 3; i += 1) {
      attempts.push(
        await call(api, 'POST', '/me/screen-lock/unlock', { token, body: { pin: '1111' } }),
      );
    }
    expect(attempts.map((r) => r.status)).toEqual([422, 422, 403]);
    expect(attempts[2]!.body).toMatchObject({ code: 'SCREEN_LOCK_ATTEMPTS_EXCEEDED' });

    // Jeton d'accès et renouvellement refusés : retour à la connexion
    expect((await call(api, 'GET', '/me', { token })).status).toBe(401);
    const refresh = await call(api, 'POST', '/auth/refresh', {
      headers: mobile,
      body: { refreshToken: session.refreshToken },
    });
    expect(refresh.status).toBe(401);
    expect(
      await api.prisma.auditLog.count({
        where: { targetId: user.id, action: 'identity.session.screen_lock_signed_out' },
      }),
    ).toBe(1);

    // Une nouvelle connexion remet le compteur à zéro
    await login(api, user.email);
    const saved = await api.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(saved.pinAttempts).toBe(0);
  });

  it('essais envoyés en même temps : jamais plus que le maximum vérifié', async () => {
    const user = await createUser(api, { roles: ['CHEF_DEPOT'] });
    const token = await login(api, user.email);
    await enable(token);
    await call(api, 'POST', '/me/screen-lock/lock', { token });
    // Douze PIN faux partis ensemble : chaque essai est compté avant d'être vérifié, donc au plus
    // 5 vérifications ; les suivants ferment la session sans comparer le PIN
    const pins = Array.from({ length: 12 }, (_, i) => String(1000 + i * 7));
    const responses = await Promise.all(
      pins.map((pin) => call(api, 'POST', '/me/screen-lock/unlock', { token, body: { pin } })),
    );
    const statuses = responses.map((r) => r.status).sort();
    expect(statuses.filter((s) => s === 422)).toHaveLength(4);
    // Les autres : 403 (session fermée par cet essai) ou 401 (jeton déjà refusé en arrivant)
    expect(statuses.filter((s) => s === 403 || s === 401)).toHaveLength(8);
    expect(statuses).toContain(403);
  });

  it('verrouillage coupé entre-temps : déverrouiller passe sans PIN', async () => {
    const user = await createUser(api, { roles: ['CHEF_DEPOT'] });
    const token = await login(api, user.email);
    const other = await login(api, user.email);
    await enable(token);
    await call(api, 'POST', '/me/screen-lock/lock', { token });
    await call(api, 'POST', '/me/screen-lock/disable', {
      token: other,
      body: { currentPassword: PASSWORD },
    });
    expect((await screenLockOf(token)).locked).toBe(false);
    expect(
      (await call(api, 'POST', '/me/screen-lock/unlock', { token, body: { pin: '0101' } })).status,
    ).toBe(204);
  });
});
