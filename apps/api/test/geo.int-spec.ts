// Test d'intégration : demande les services de développement (`pnpm infra:up`).
// Référentiel géographique (DS-02 §2.1, DS-08 §5.1, DAT §7, §8, §10).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  call,
  createBranch,
  createUser,
  login,
  resetData,
  startApi,
  type TestApi,
} from './helpers.js';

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

async function userToken(roles: string[], branchIds: string[]): Promise<string> {
  const user = await createUser(api, { roles, scope: { branchIds } });
  return login(api, user.email);
}

describe('référentiel (lecture : connecté, DAT §8)', () => {
  it('liste les 24 gouvernorats et les délégations d’un gouvernorat', async () => {
    const token = await userToken(['MARCHAND_LITE'], []);
    const governorates = await call<{ code: string }[]>(api, 'GET', '/geo/governorates', { token });
    expect(governorates.status).toBe(200);
    expect(governorates.body).toHaveLength(24);
    const sousse = await call<{ name: string }[]>(
      api,
      'GET',
      '/geo/governorates/SOUSSE/delegations',
      {
        token,
      },
    );
    expect(sousse.body.map((d) => d.name)).toContain('Hammam Sousse');
    expect(
      (await call(api, 'GET', '/geo/governorates/INCONNU/delegations', { token })).status,
    ).toBe(404);
  });

  it('DAT §4 recherche tolérante aux fautes (pg_trgm)', async () => {
    const token = await userToken(['MARCHAND_LITE'], []);
    const result = await call<{ name: string }[]>(api, 'GET', '/geo/delegations?q=Hamam%20Souse', {
      token,
    });
    expect(result.status).toBe(200);
    expect(result.body[0]?.name).toBe('Hammam Sousse');
  });

  it('décision n° 44 filtre la recherche par un code de gouvernorat lisible (BOUZID)', async () => {
    const token = await userToken(['MARCHAND_LITE'], []);
    const governorates = await call<{ id: string; code: string }[]>(
      api,
      'GET',
      '/geo/governorates',
      { token },
    );
    const bouzid = governorates.body.find((g) => g.code === 'BOUZID');
    expect(bouzid).toBeDefined();
    const result = await call<{ governorateId: string }[]>(
      api,
      'GET',
      '/geo/delegations?q=Regueb&governorateCode=BOUZID',
      { token },
    );
    expect(result.status).toBe(200);
    expect(result.body.length).toBeGreaterThan(0);
    expect(result.body.every((d) => d.governorateId === bouzid!.id)).toBe(true);
  });

  it('refuse la lecture sans connexion', async () => {
    expect((await call(api, 'GET', '/geo/governorates')).status).toBe(401);
  });

  it('le cache est invalidé après une écriture', async () => {
    const admin = await createUser(api, { roles: ['SUPER_ADMIN'], scope: { global: true } });
    const token = await api.app
      .get((await import('../src/core/auth/token.service.js')).TokenService)
      .signAccess({ userId: admin.id, sessionId: crypto.randomUUID(), authVersion: 1 }, 600);
    expect((await call<unknown[]>(api, 'GET', '/branches', { token })).body).toHaveLength(0);
    expect(
      (
        await call(api, 'POST', '/branches', {
          token,
          body: { code: 'T_CACHE', name: 'Agence cache', kind: 'AGENCY' },
        })
      ).status,
    ).toBe(201);
    expect((await call<unknown[]>(api, 'GET', '/branches', { token })).body).toHaveLength(1);
  });
});

describe('circuits (DS-08 §5.1, décision n° 38)', () => {
  it('DAT §10 hors périmètre : 404, comme si l’agence n’existait pas', async () => {
    const branchA = await createBranch(api, 'T_A');
    const branchB = await createBranch(api, 'T_B');
    const circuitB = await api.prisma.circuit.create({
      data: { branchId: branchB, code: 'B-01', name: 'B', zone: 'A' },
    });
    const token = await userToken(['CHEF_DEPOT'], [branchA]);
    expect((await call(api, 'GET', `/circuits?branchId=${branchA}`, { token })).status).toBe(200);
    expect((await call(api, 'GET', `/circuits?branchId=${branchB}`, { token })).status).toBe(404);
    expect((await call(api, 'GET', `/circuits/${circuitB.id}`, { token })).status).toBe(404);
    const create = await call(api, 'POST', '/circuits', {
      token,
      body: { branchId: branchB, code: 'B-02', name: 'B2', zone: 'A' },
    });
    expect(create.status).toBe(404);
  });

  it('sans agence précisée, ne liste que les circuits du périmètre', async () => {
    const branchA = await createBranch(api, 'T_A');
    const branchB = await createBranch(api, 'T_B');
    await api.prisma.circuit.create({
      data: { branchId: branchA, code: 'A-01', name: 'A', zone: 'A' },
    });
    await api.prisma.circuit.create({
      data: { branchId: branchB, code: 'B-01', name: 'B', zone: 'A' },
    });
    const token = await userToken(['AGENT_DISPATCH'], [branchA]);
    const list = await call<{ code: string }[]>(api, 'GET', '/circuits', { token });
    expect(list.body.map((c) => c.code)).toEqual(['A-01']);
  });

  it('crée un circuit avec ses jours de passage, puis refuse un code déjà pris (409)', async () => {
    const branchA = await createBranch(api, 'T_A');
    const token = await userToken(['AGENT_DISPATCH'], [branchA]);
    const body = {
      branchId: branchA,
      code: 'A-01',
      name: 'Circuit rural',
      zone: 'C',
      openDays: [4, 2, 2],
    };
    const created = await call<{ openDays: number[]; zone: string }>(api, 'POST', '/circuits', {
      token,
      body,
    });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ zone: 'C', openDays: [2, 4] });
    const duplicate = await call(api, 'POST', '/circuits', { token, body });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body).toMatchObject({ code: 'CIRCUIT_CODE_TAKEN' });
  });

  it('DAT §8 modification concurrente : 409 VERSION_CONFLICT', async () => {
    const branchA = await createBranch(api, 'T_A');
    const circuit = await api.prisma.circuit.create({
      data: { branchId: branchA, code: 'A-01', name: 'A', zone: 'A' },
    });
    const token = await userToken(['CHEF_DEPOT'], [branchA]);
    const first = await call<{ version: number }>(api, 'PATCH', `/circuits/${circuit.id}`, {
      token,
      body: { version: 1, name: 'Un' },
    });
    expect(first.status).toBe(200);
    expect(first.body.version).toBe(2);
    const stale = await call(api, 'PATCH', `/circuits/${circuit.id}`, {
      token,
      body: { version: 1, name: 'Deux' },
    });
    expect(stale.status).toBe(409);
    expect(stale.body).toMatchObject({ code: 'VERSION_CONFLICT' });
  });

  it('archive sans supprimer, et trace chaque écriture dans audit_log', async () => {
    const branchA = await createBranch(api, 'T_A');
    const circuit = await api.prisma.circuit.create({
      data: { branchId: branchA, code: 'A-01', name: 'A', zone: 'A' },
    });
    const token = await userToken(['CHEF_DEPOT'], [branchA]);
    const archived = await call<{ archivedAt: string | null }>(
      api,
      'POST',
      `/circuits/${circuit.id}/archive`,
      { token, body: { version: 1 } },
    );
    expect(archived.status).toBe(200);
    expect(archived.body.archivedAt).not.toBeNull();
    expect(await api.prisma.circuit.count({ where: { id: circuit.id } })).toBe(1);
    expect(
      (await call<unknown[]>(api, 'GET', `/circuits?branchId=${branchA}`, { token })).body,
    ).toHaveLength(0);
    const audit = await api.prisma.auditLog.findFirst({
      where: { action: 'geo.circuit.archived', targetId: circuit.id },
    });
    expect(audit?.actorUserId).toBeTruthy();
  });

  it('DAT §11 le journal d’audit refuse toute modification', async () => {
    const branchA = await createBranch(api, 'T_A');
    const token = await userToken(['CHEF_DEPOT'], [branchA]);
    await call(api, 'POST', '/circuits', {
      token,
      body: { branchId: branchA, code: 'A-01', name: 'A', zone: 'A' },
    });
    await expect(
      api.prisma.auditLog.updateMany({ data: { action: 'falsifié' } }),
    ).rejects.toThrow();
    await expect(api.prisma.auditLog.deleteMany({})).rejects.toThrow();
  });
});

describe('décision n° 44 : codes en nom complet', () => {
  it('renvoie le code lisible sans code INS (décision n° 63), et refuse un code d’agence abrégé', async () => {
    const admin = await createUser(api, { roles: ['SUPER_ADMIN'], scope: { global: true } });
    const token = await api.app
      .get((await import('../src/core/auth/token.service.js')).TokenService)
      .signAccess({ userId: admin.id, sessionId: crypto.randomUUID(), authVersion: 1 }, 600);
    const governorates = await call<{ code: string; insCode?: string }[]>(
      api,
      'GET',
      '/geo/governorates',
      { token },
    );
    expect(governorates.body).toContainEqual(
      expect.objectContaining({ code: 'BEN_AROUS', name: 'Ben Arous' }),
    );
    expect(governorates.body.every((g) => g.insCode === undefined)).toBe(true);
    const zones = await call<unknown[]>(api, 'GET', '/geo/governorates/BEN_AROUS/delegations', {
      token,
    });
    expect(zones.status).toBe(200);
    expect(zones.body.length).toBeGreaterThan(0);
    const abbreviated = await call(api, 'POST', '/branches', {
      token,
      body: { code: 'TUN-2', name: 'Agence abrégée', kind: 'AGENCY' },
    });
    expect(abbreviated.status).toBe(400);
  });
});
