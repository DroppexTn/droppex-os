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

describe('décision n° 64 : gouvernorats et zones modifiables', () => {
  type Governorate = { id: string; code: string; name: string; zoneCount: number; version: number };
  type Zone = {
    id: string;
    name: string;
    version: number;
    delivery: {
      kind: string;
      minHours: number | null;
      maxHours: number | null;
      perWeek: number | null;
      label: string | null;
    };
  };

  async function adminToken(): Promise<string> {
    // Super Admin : 2FA obligatoire, jeton signé directement
    const admin = await createUser(api, { roles: ['SUPER_ADMIN'], scope: { global: true } });
    return api.app
      .get((await import('../src/core/auth/token.service.js')).TokenService)
      .signAccess({ userId: admin.id, sessionId: crypto.randomUUID(), authVersion: 1 }, 600);
  }
  const governorate = async (token: string, code: string) =>
    (await call<Governorate[]>(api, 'GET', '/geo/governorates', { token })).body.find(
      (g) => g.code === code,
    )!;
  const zoneOf = async (token: string, code: string, name: string) =>
    (await call<Zone[]>(api, 'GET', `/geo/governorates/${code}/delegations`, { token })).body.find(
      (z) => z.name === name,
    )!;

  it('donne le nombre de zones non archivées de chaque gouvernorat', async () => {
    const token = await userToken(['MARCHAND_LITE'], []);
    const list = await call<Governorate[]>(api, 'GET', '/geo/governorates', { token });
    const total = list.body.reduce((sum, g) => sum + g.zoneCount, 0);
    expect(total).toBe(await api.prisma.delegation.count({ where: { archivedAt: null } }));
    const zones = await call<unknown[]>(api, 'GET', '/geo/governorates/SFAX/delegations', {
      token,
    });
    expect(list.body.find((g) => g.code === 'SFAX')?.zoneCount).toBe(zones.body.length);
  });

  it('renomme un gouvernorat sans changer son code, trace l’audit, 409 sur une version périmée', async () => {
    const token = await adminToken();
    const before = await governorate(token, 'SFAX');
    const renamed = await call<Governorate>(api, 'PATCH', '/geo/governorates/SFAX', {
      token,
      body: { version: before.version, name: '  Sfax Ville  ' },
    });
    try {
      expect(renamed.status).toBe(200);
      expect(renamed.body).toMatchObject({ code: 'SFAX', name: 'Sfax Ville' });
      expect((await governorate(token, 'SFAX')).name).toBe('Sfax Ville');
      const audit = await api.prisma.auditLog.findFirstOrThrow({
        where: { action: 'geo.governorate.updated', targetId: before.id },
        orderBy: { at: 'desc' },
      });
      expect(audit).toMatchObject({ before: { name: before.name }, after: { name: 'Sfax Ville' } });
      const stale = await call(api, 'PATCH', '/geo/governorates/SFAX', {
        token,
        body: { version: before.version, name: 'Autre' },
      });
      expect(stale.status).toBe(409);
      expect(stale.body).toMatchObject({ code: 'VERSION_CONFLICT' });
      expect(
        (
          await call(api, 'PATCH', '/geo/governorates/INCONNU', {
            token,
            body: { version: 1, name: 'X Y' },
          })
        ).status,
      ).toBe(404);
    } finally {
      await call(api, 'PATCH', '/geo/governorates/SFAX', {
        token,
        body: { version: renamed.body.version, name: before.name },
      });
    }
  });

  it('renomme une zone et change son délai (sans libellé), 409 sous le nom s’il est déjà pris', async () => {
    const token = await adminToken();
    const kerkennah = await zoneOf(token, 'SFAX', 'Kerkennah');
    const updated = await call<Zone>(api, 'PATCH', `/geo/delegations/${kerkennah.id}`, {
      token,
      body: {
        version: kerkennah.version,
        name: 'Îles Kerkennah',
        delivery: { kind: 'HOURS', minHours: 48, maxHours: 72 },
      },
    });
    try {
      expect(updated.status).toBe(200);
      expect(updated.body).toMatchObject({
        name: 'Îles Kerkennah',
        delivery: { kind: 'HOURS', minHours: 48, maxHours: 72, perWeek: null, label: null },
      });
      const row = await api.prisma.delegation.findUniqueOrThrow({ where: { id: kerkennah.id } });
      expect(row.sourceName).toBe('Kerkennah');

      const weekly = await call<Zone>(api, 'PATCH', `/geo/delegations/${kerkennah.id}`, {
        token,
        body: { version: updated.body.version, delivery: { kind: 'WEEKLY', perWeek: 0.5 } },
      });
      expect(weekly.body.delivery).toMatchObject({ kind: 'WEEKLY', perWeek: 0.5, minHours: null });
      updated.body.version = weekly.body.version;

      const other = await zoneOf(token, 'SFAX', 'Sakiet Ezzit');
      const taken = await call<{ code: string; errors: { path: string }[] }>(
        api,
        'PATCH',
        `/geo/delegations/${other.id}`,
        { token, body: { version: other.version, name: 'Îles Kerkennah' } },
      );
      expect(taken.status).toBe(409);
      expect(taken.body.code).toBe('DELEGATION_NAME_TAKEN');
      expect(taken.body.errors.map((e) => e.path)).toEqual(['name']);
    } finally {
      await call(api, 'PATCH', `/geo/delegations/${kerkennah.id}`, {
        token,
        body: {
          version: updated.body.version,
          name: kerkennah.name,
          delivery: { kind: 'WEEKLY', perWeek: kerkennah.delivery.perWeek },
        },
      });
      await api.prisma.delegation.update({
        where: { id: kerkennah.id },
        data: { deliveryDelayLabel: kerkennah.delivery.label },
      });
    }
  });

  it('refuse un délai incohérent, avec l’erreur sous le champ', async () => {
    const token = await adminToken();
    const zone = await zoneOf(token, 'SFAX', 'Kerkennah');
    const cases = [
      [{ kind: 'HOURS', minHours: 72, maxHours: 24 }, 'delivery.maxHours'],
      [{ kind: 'HOURS', minHours: 0 }, 'delivery.minHours'],
      [{ kind: 'WEEKLY', perWeek: 8 }, 'delivery.perWeek'],
      [{ kind: 'OUT_OF_ZONE', minHours: 24 }, 'delivery'],
    ] as const;
    for (const [delivery, path] of cases) {
      const response = await call<{ code: string; errors: { path: string }[] }>(
        api,
        'PATCH',
        `/geo/delegations/${zone.id}`,
        { token, body: { version: zone.version, delivery } },
      );
      expect(response.status).toBe(400);
      expect(response.body.code).toBe('VALIDATION_FAILED');
      expect(response.body.errors.map((e) => e.path)).toContain(path);
    }
  });
});
