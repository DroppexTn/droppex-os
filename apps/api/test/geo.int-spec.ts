// Test d'intégration : demande les services de développement (`pnpm infra:up`).
// Référentiel géographique (DS-02 §2.1, DS-08 §5.1, DAT §7, §8, §10).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  call,
  createBranch,
  createUser,
  login,
  PASSWORD,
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

async function adminToken(): Promise<string> {
  // Super Admin : 2FA obligatoire, jeton signé directement
  const admin = await createUser(api, { roles: ['SUPER_ADMIN'], scope: { global: true } });
  return api.app
    .get((await import('../src/core/auth/token.service.js')).TokenService)
    .signAccess({ userId: admin.id, sessionId: crypto.randomUUID(), authVersion: 1 }, 600);
}

type DelegationRow = {
  id: string;
  name: string;
  version: number;
  defaultCircuitId: string | null;
  branchId: string | null;
};
const delegationOf = async (token: string, code: string, name: string) =>
  (
    await call<DelegationRow[]>(api, 'GET', `/geo/governorates/${code}/delegations`, { token })
  ).body.find((d) => d.name === name)!;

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

  it('décision n° 69 : suppression douce, ligne gardée, code libéré, audit', async () => {
    const branchA = await createBranch(api, 'T_A');
    const circuit = await api.prisma.circuit.create({
      data: { branchId: branchA, code: 'A-01', name: 'A', zone: 'A' },
    });
    const token = await userToken(['CHEF_DEPOT'], [branchA]);
    const remove = (version: number) =>
      call(api, 'DELETE', `/circuits/${circuit.id}?version=${version}`, { token });
    expect((await remove(5)).status).toBe(409);
    expect((await remove(1)).status).toBe(204);
    const row = await api.prisma.circuit.findUniqueOrThrow({ where: { id: circuit.id } });
    expect(row.deletedAt).not.toBeNull();
    expect(row.code).toBeNull();
    expect(
      (await call<unknown[]>(api, 'GET', `/circuits?branchId=${branchA}`, { token })).body,
    ).toHaveLength(0);
    expect((await call(api, 'GET', `/circuits/${circuit.id}`, { token })).status).toBe(404);
    expect((await remove(2)).status).toBe(404);
    const audit = await api.prisma.auditLog.findFirst({
      where: { action: 'geo.circuit.deleted', targetId: circuit.id },
    });
    expect(audit?.actorUserId).toBeTruthy();
    expect(audit?.before).toMatchObject({ code: 'A-01' });
    // Le code est de nouveau libre dans l'agence
    const again = await call(api, 'POST', '/circuits', {
      token,
      body: { branchId: branchA, code: 'A-01', name: 'Nouveau A', zone: 'A' },
    });
    expect(again.status).toBe(201);
  });

  it('décision n° 69 : supprimer demande le niveau Validation et le périmètre', async () => {
    const branchA = await createBranch(api, 'T_A');
    const branchB = await createBranch(api, 'T_B');
    const mine = await api.prisma.circuit.create({
      data: { branchId: branchA, code: 'A-01', name: 'A', zone: 'A' },
    });
    const foreign = await api.prisma.circuit.create({
      data: { branchId: branchB, code: 'B-01', name: 'B', zone: 'A' },
    });
    const dispatch = await userToken(['AGENT_DISPATCH'], [branchA]);
    expect(
      (await call(api, 'DELETE', `/circuits/${mine.id}?version=1`, { token: dispatch })).status,
    ).toBe(403);
    const chef = await userToken(['CHEF_DEPOT'], [branchA]);
    expect(
      (await call(api, 'DELETE', `/circuits/${foreign.id}?version=1`, { token: chef })).status,
    ).toBe(404);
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
    const delegations = await call<unknown[]>(
      api,
      'GET',
      '/geo/governorates/BEN_AROUS/delegations',
      { token },
    );
    expect(delegations.status).toBe(200);
    expect(delegations.body.length).toBeGreaterThan(0);
    const abbreviated = await call(api, 'POST', '/branches', {
      token,
      body: { code: 'TUN-2', name: 'Agence abrégée', kind: 'AGENCY' },
    });
    expect(abbreviated.status).toBe(400);
  });
});

describe('décision n° 68 : suppression douce d’une agence', () => {
  const remove = (token: string, id: string, version: number) =>
    call<{ code?: string; errors?: { path: string; code: string }[] }>(
      api,
      'DELETE',
      `/branches/${id}?version=${version}`,
      { token },
    );

  it('supprime une agence inutilisée : absente des lectures, code libéré, audit avec le code', async () => {
    const token = await adminToken();
    const id = await createBranch(api, 'T_GONE');
    const deleted = await remove(token, id, 1);
    expect(deleted.status).toBe(204);
    expect((await call(api, 'GET', `/branches/${id}`, { token })).status).toBe(404);
    expect(
      (await call<{ id: string }[]>(api, 'GET', '/branches', { token })).body.map((b) => b.id),
    ).not.toContain(id);
    const row = await api.prisma.branch.findUniqueOrThrow({ where: { id } });
    expect(row.deletedAt).not.toBeNull();
    expect(row.code).toBeNull();
    const audit = await api.prisma.auditLog.findFirst({
      where: { action: 'geo.branch.deleted', targetId: id },
    });
    expect(audit?.before).toMatchObject({ code: 'T_GONE' });
    const reused = await call(api, 'POST', '/branches', {
      token,
      body: { code: 'T_GONE', name: 'Nouvelle agence', kind: 'AGENCY' },
    });
    expect(reused.status).toBe(201);
    expect((await remove(token, id, 2)).status).toBe(404);
  });

  it('refuse tant qu’un circuit actif ou un compte dépend de l’agence (422 BRANCH_IN_USE)', async () => {
    const token = await adminToken();
    const id = await createBranch(api, 'T_USED');
    const circuit = await api.prisma.circuit.create({
      data: { branchId: id, code: 'U-01', name: 'U', zone: 'A' },
    });
    const user = await createUser(api, { roles: ['MAGASINIER'], scope: { branchIds: [id] } });
    const refused = await remove(token, id, 1);
    expect(refused.status).toBe(422);
    expect(refused.body.code).toBe('BRANCH_IN_USE');
    expect(refused.body.errors?.map((e) => e.code)).toEqual([
      'BRANCH_HAS_ACTIVE_CIRCUITS',
      'BRANCH_HAS_ACCOUNTS',
    ]);
    // Circuit supprimé (décision n° 69) : ne compte plus ; compte supprimé : ne compte plus
    await api.prisma.circuit.update({
      where: { id: circuit.id },
      data: { deletedAt: new Date(), code: null },
    });
    expect((await remove(token, id, 1)).body.errors?.map((e) => e.code)).toEqual([
      'BRANCH_HAS_ACCOUNTS',
    ]);
    await api.prisma.user.update({ where: { id: user.id }, data: { deletedAt: new Date() } });
    expect((await remove(token, id, 1)).status).toBe(204);
  });

  it('409 sur une version périmée ; 403 sans geo.referential Validation', async () => {
    const id = await createBranch(api, 'T_STALE');
    const token = await adminToken();
    expect((await remove(token, id, 7)).body.code).toBe('VERSION_CONFLICT');
    const chef = await userToken(['CHEF_DEPOT'], [id]);
    expect((await remove(chef, id, 1)).status).toBe(403);
  });

  it('une agence supprimée ne s’attribue plus : périmètre d’un compte, nouveau circuit', async () => {
    const token = await adminToken();
    const id = await createBranch(api, 'T_DEAD');
    expect((await remove(token, id, 1)).status).toBe(204);
    const magasinier = await api.prisma.role.findFirstOrThrow({ where: { code: 'MAGASINIER' } });
    const account = await call<{ code?: string }>(api, 'POST', '/admin/users', {
      token,
      body: {
        audience: 'STAFF',
        displayName: 'Compte test',
        email: `test-${crypto.randomUUID()}@droppex.test`,
        password: PASSWORD,
        roleIds: [magasinier.id],
        scopes: [{ scopeType: 'BRANCH', scopeId: id }],
      },
    });
    expect(account.status).toBe(422);
    expect(account.body.code).toBe('BRANCH_NOT_FOUND');
    const circuit = await call(api, 'POST', '/circuits', {
      token,
      body: { branchId: id, code: 'D-01', name: 'Circuit D', zone: 'A' },
    });
    expect(circuit.status).toBe(404);
  });
});

describe('décision n° 64 : gouvernorats et délégations modifiables', () => {
  type Governorate = {
    id: string;
    code: string;
    name: string;
    delegationCount: number;
    version: number;
  };
  type Delegation = { id: string; name: string; version: number };

  const governorate = async (token: string, code: string) =>
    (await call<Governorate[]>(api, 'GET', '/geo/governorates', { token })).body.find(
      (g) => g.code === code,
    )!;

  it('donne le nombre de délégations non archivées de chaque gouvernorat', async () => {
    const token = await userToken(['MARCHAND_LITE'], []);
    const list = await call<Governorate[]>(api, 'GET', '/geo/governorates', { token });
    const total = list.body.reduce((sum, g) => sum + g.delegationCount, 0);
    expect(total).toBe(await api.prisma.delegation.count({ where: { archivedAt: null } }));
    const delegations = await call<unknown[]>(api, 'GET', '/geo/governorates/SFAX/delegations', {
      token,
    });
    expect(list.body.find((g) => g.code === 'SFAX')?.delegationCount).toBe(delegations.body.length);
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

  it('renomme une délégation, 409 sous le nom s’il est déjà pris', async () => {
    const token = await adminToken();
    const kerkennah = await delegationOf(token, 'SFAX', 'Kerkennah');
    const updated = await call<Delegation>(api, 'PATCH', `/geo/delegations/${kerkennah.id}`, {
      token,
      body: { version: kerkennah.version, name: 'Îles Kerkennah' },
    });
    try {
      expect(updated.status).toBe(200);
      expect(updated.body).toMatchObject({ name: 'Îles Kerkennah' });
      const row = await api.prisma.delegation.findUniqueOrThrow({ where: { id: kerkennah.id } });
      expect(row.sourceName).toBe('Kerkennah');

      const other = await delegationOf(token, 'SFAX', 'Sakiet Ezzit');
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
        body: { version: updated.body.version, name: kerkennah.name },
      });
    }
  });

  it('décision n° 65 : refuse un délai, une agence ou un circuit dans la délégation', async () => {
    const token = await adminToken();
    const kerkennah = await delegationOf(token, 'SFAX', 'Kerkennah');
    for (const extra of [
      { delivery: { kind: 'UNDEFINED' } },
      { branchId: crypto.randomUUID() },
      { defaultCircuitId: crypto.randomUUID() },
    ]) {
      const response = await call<{ code: string }>(
        api,
        'PATCH',
        `/geo/delegations/${kerkennah.id}`,
        { token, body: { version: kerkennah.version, ...extra } },
      );
      expect(response.status).toBe(400);
      expect(response.body.code).toBe('VALIDATION_FAILED');
    }
  });
});

describe('décision n° 65 : délégations rattachées par le circuit seul', () => {
  type Circuit = {
    id: string;
    version: number;
    delegationCount: number;
  };
  type Problem = { code: string; errors?: { path: string }[] };

  async function circuitIn(branchId: string, code: string) {
    return api.prisma.circuit.create({ data: { branchId, code, name: code, zone: 'A' } });
  }
  const put = (token: string, circuit: { id: string }, version: number, delegationIds: string[]) =>
    call<Circuit & Problem>(api, 'PUT', `/circuits/${circuit.id}/delegations`, {
      token,
      body: { version, delegationIds },
    });

  it('ajoute, retire et liste les délégations ; l’agence de la délégation vient du circuit', async () => {
    const branchA = await createBranch(api, 'T_A');
    const circuit = await circuitIn(branchA, 'A-01');
    const token = await userToken(['AGENT_DISPATCH'], [branchA]);
    const admin = await adminToken();
    const kerkennah = await delegationOf(admin, 'SFAX', 'Kerkennah');
    const sakiet = await delegationOf(admin, 'SFAX', 'Sakiet Ezzit');
    expect(kerkennah).toMatchObject({ defaultCircuitId: null, branchId: null });

    const added = await put(token, circuit, 1, [kerkennah.id, sakiet.id]);
    expect(added.status).toBe(200);
    expect(added.body).toMatchObject({ version: 2, delegationCount: 2 });
    const list = await call<{ name: string; governorateCode: string }[]>(
      api,
      'GET',
      `/circuits/${circuit.id}/delegations`,
      { token },
    );
    expect(list.body.map((d) => d.name)).toEqual(['Kerkennah', 'Sakiet Ezzit']);
    expect(list.body[0]?.governorateCode).toBe('SFAX');
    expect(await delegationOf(admin, 'SFAX', 'Kerkennah')).toMatchObject({
      defaultCircuitId: circuit.id,
      branchId: branchA,
    });
    const search = await call<{ id: string; branchId: string | null }[]>(
      api,
      'GET',
      '/geo/delegations?q=Kerkennah',
      { token },
    );
    expect(search.body.find((d) => d.id === kerkennah.id)?.branchId).toBe(branchA);

    const removed = await put(token, circuit, 2, [sakiet.id]);
    expect(removed.body.delegationCount).toBe(1);
    expect((await delegationOf(admin, 'SFAX', 'Kerkennah')).branchId).toBeNull();
    const audit = await api.prisma.auditLog.findFirstOrThrow({
      where: { action: 'geo.circuit.delegations_changed', targetId: circuit.id },
      orderBy: { at: 'desc' },
    });
    expect(audit.after).toMatchObject({ added: [], removed: [kerkennah.id] });
  });

  it('déplace une délégation depuis un autre circuit du périmètre', async () => {
    const branchA = await createBranch(api, 'T_A');
    const first = await circuitIn(branchA, 'A-01');
    const second = await circuitIn(branchA, 'A-02');
    const token = await userToken(['CHEF_DEPOT'], [branchA]);
    const kerkennah = await delegationOf(token, 'SFAX', 'Kerkennah');
    await put(token, first, 1, [kerkennah.id]);
    const moved = await put(token, second, 1, [kerkennah.id]);
    expect(moved.status).toBe(200);
    expect((await delegationOf(token, 'SFAX', 'Kerkennah')).defaultCircuitId).toBe(second.id);
    const firstNow = await call<Circuit>(api, 'GET', `/circuits/${first.id}`, { token });
    expect(firstNow.body.delegationCount).toBe(0);
  });

  it('refuse une délégation d’un circuit d’une agence hors périmètre (422), une inconnue, une version périmée', async () => {
    const branchA = await createBranch(api, 'T_A');
    const branchB = await createBranch(api, 'T_B');
    const mine = await circuitIn(branchA, 'A-01');
    const foreign = await circuitIn(branchB, 'B-01');
    const kerkennah = await delegationOf(await adminToken(), 'SFAX', 'Kerkennah');
    await api.prisma.delegation.update({
      where: { id: kerkennah.id },
      data: { defaultCircuitId: foreign.id },
    });
    const token = await userToken(['AGENT_DISPATCH'], [branchA]);

    const taken = await put(token, mine, 1, [kerkennah.id]);
    expect(taken.status).toBe(422);
    expect(taken.body.code).toBe('DELEGATION_IN_FOREIGN_CIRCUIT');
    expect(taken.body.errors?.map((e) => e.path)).toEqual(['delegationIds']);

    const unknown = await put(token, mine, 1, [crypto.randomUUID()]);
    expect(unknown.status).toBe(422);
    expect(unknown.body.code).toBe('DELEGATION_NOT_FOUND');

    expect((await put(token, mine, 7, [])).status).toBe(409);
    expect((await put(token, foreign, 1, [])).status).toBe(404);
    expect((await call(api, 'GET', `/circuits/${foreign.id}/delegations`, { token })).status).toBe(
      404,
    );
  });

  it('décision n° 69 : la suppression détache les délégations ; un circuit supprimé n’en reçoit plus', async () => {
    const branchA = await createBranch(api, 'T_A');
    const circuit = await circuitIn(branchA, 'A-01');
    const token = await userToken(['CHEF_DEPOT'], [branchA]);
    const kerkennah = await delegationOf(token, 'SFAX', 'Kerkennah');
    await put(token, circuit, 1, [kerkennah.id]);
    const deleted = await call(api, 'DELETE', `/circuits/${circuit.id}?version=2`, { token });
    expect(deleted.status).toBe(204);
    expect(await delegationOf(token, 'SFAX', 'Kerkennah')).toMatchObject({
      defaultCircuitId: null,
      branchId: null,
    });
    const audit = await api.prisma.auditLog.findFirst({
      where: { action: 'geo.circuit.deleted', targetId: circuit.id },
    });
    expect(audit?.after).toEqual({ detachedDelegationIds: [kerkennah.id] });
    const refused = await put(token, circuit, 3, [kerkennah.id]);
    expect(refused.status).toBe(404);
  });
});

describe('décision n° 66 : circuit choisi depuis la délégation', () => {
  type Problem = { code: string; errors?: { path: string }[] };
  const circuitIn = (branchId: string, code: string) =>
    api.prisma.circuit.create({ data: { branchId, code, name: code, zone: 'B' } });
  const setCircuit = (token: string, id: string, version: number, circuitId: string | null) =>
    call<DelegationRow & Problem>(api, 'PUT', `/geo/delegations/${id}/circuit`, {
      token,
      body: { version, circuitId },
    });

  it('rattache, déplace puis détache ; les circuits concernés changent de version', async () => {
    const branchA = await createBranch(api, 'T_A');
    const first = await circuitIn(branchA, 'A-01');
    const second = await circuitIn(branchA, 'A-02');
    const token = await userToken(['AGENT_DISPATCH'], [branchA]);
    const kerkennah = await delegationOf(token, 'SFAX', 'Kerkennah');

    const attached = await setCircuit(token, kerkennah.id, kerkennah.version, first.id);
    expect(attached.status).toBe(200);
    expect(attached.body).toMatchObject({ defaultCircuitId: first.id, branchId: branchA });

    const moved = await setCircuit(token, kerkennah.id, attached.body.version, second.id);
    expect(moved.body.defaultCircuitId).toBe(second.id);
    const firstNow = await api.prisma.circuit.findUniqueOrThrow({ where: { id: first.id } });
    expect(firstNow.version).toBe(3);

    const detached = await setCircuit(token, kerkennah.id, moved.body.version, null);
    expect(detached.body).toMatchObject({ defaultCircuitId: null, branchId: null });
    const audit = await api.prisma.auditLog.findFirstOrThrow({
      where: { action: 'geo.delegation.circuit_changed', targetId: kerkennah.id },
      orderBy: { at: 'desc' },
    });
    expect(audit.before).toEqual({ circuitId: second.id });
    expect(audit.after).toEqual({ circuitId: null });
  });

  it('refuse un circuit hors périmètre ou supprimé, une délégation d’un circuit hors périmètre, une version périmée', async () => {
    const branchA = await createBranch(api, 'T_A');
    const branchB = await createBranch(api, 'T_B');
    const mine = await circuitIn(branchA, 'A-01');
    const foreign = await circuitIn(branchB, 'B-01');
    const deleted = await api.prisma.circuit.create({
      data: { branchId: branchA, code: null, name: 'A-99', zone: 'A', deletedAt: new Date() },
    });
    const token = await userToken(['CHEF_DEPOT'], [branchA]);
    const kerkennah = await delegationOf(token, 'SFAX', 'Kerkennah');

    const outside = await setCircuit(token, kerkennah.id, kerkennah.version, foreign.id);
    expect(outside.status).toBe(422);
    expect(outside.body.code).toBe('CIRCUIT_NOT_FOUND');
    expect(outside.body.errors?.map((e) => e.path)).toEqual(['circuitId']);
    const closed = await setCircuit(token, kerkennah.id, kerkennah.version, deleted.id);
    expect(closed.body.code).toBe('CIRCUIT_NOT_FOUND');
    const stale = await setCircuit(token, kerkennah.id, kerkennah.version + 5, mine.id);
    expect(stale.status).toBe(409);

    await api.prisma.delegation.update({
      where: { id: kerkennah.id },
      data: { defaultCircuitId: foreign.id },
    });
    const fresh = await delegationOf(token, 'SFAX', 'Kerkennah');
    const taken = await setCircuit(token, kerkennah.id, fresh.version, mine.id);
    expect(taken.status).toBe(422);
    expect(taken.body.code).toBe('DELEGATION_IN_FOREIGN_CIRCUIT');
  });
});
