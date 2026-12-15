// Test d'intégration : demande les services de développement (`pnpm infra:up`).
// Données de démo : circuits des 8 agences et rattachement des délégations (question n° 36, décision n° 65).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { readDemoCircuits, seedDemoCircuits } from '../src/cli/demo/seed-demo-circuits.js';
import {
  readJson,
  seedReference,
  type Branches,
  type ReferenceDelegations,
} from '../src/cli/seed-reference.js';
import { resetData, startApi, type TestApi } from './helpers.js';

let api: TestApi;
beforeAll(async () => {
  api = await startApi();
});
afterAll(async () => {
  await resetData(api);
  await api.close();
});
beforeEach(async () => {
  await resetData(api);
  await seedReference(api.prisma);
});

const demo = readDemoCircuits();
const DAYS_BY_ZONE = { A: [1, 2, 3, 4, 5, 6], B: [1, 3, 5], C: [2, 4] };

describe('fichier des circuits de démo', () => {
  it('couvre chaque délégation de la liste officielle exactement une fois', () => {
    const reference = readJson<ReferenceDelegations>('geo/delegations.json');
    const expected = reference.governorates.flatMap((g) =>
      g.delegations.map((d) => `${g.name} / ${d}`),
    );
    const listed = demo.circuits.flatMap((c) =>
      Object.entries(c.delegations).flatMap(([g, names]) => names.map((n) => `${g} / ${n}`)),
    );
    expect(listed.length).toBe(new Set(listed).size);
    expect([...listed].sort()).toEqual([...expected].sort());
  });

  it('donne au moins un circuit à chaque agence, codes uniques par agence', () => {
    const { branches } = readJson<Branches>('geo/branches.json');
    for (const b of branches) expect(demo.circuits.some((c) => c.branch === b.code)).toBe(true);
    const keys = demo.circuits.map((c) => `${c.branch}/${c.code}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('seedDemoCircuits', () => {
  it('crée les circuits et rattache toutes les délégations', async () => {
    await seedDemoCircuits(api.prisma, demo);
    const circuits = await api.prisma.circuit.findMany({ include: { openDays: true } });
    expect(circuits).toHaveLength(demo.circuits.length);
    for (const c of circuits) {
      expect(c.openDays.map((d) => d.weekday).sort()).toEqual(DAYS_BY_ZONE[c.zone]);
    }
    expect(
      await api.prisma.delegation.count({ where: { archivedAt: null, defaultCircuitId: null } }),
    ).toBe(0);
    const sou01 = await api.prisma.circuit.findFirstOrThrow({
      where: { code: 'SOU-01', branch: { code: 'SOUSSE' } },
      include: { delegations: true },
    });
    expect(sou01.delegations.map((d) => d.sourceName)).toContain('Sousse Ville');
  });

  it('second passage : rien de créé ni de déplacé', async () => {
    await seedDemoCircuits(api.prisma, demo);
    const before = await api.prisma.delegation.findMany({
      select: { id: true, defaultCircuitId: true, version: true },
      orderBy: { id: 'asc' },
    });
    const report = await seedDemoCircuits(api.prisma, demo);
    expect(report[0]).toContain(`0 créés, ${demo.circuits.length} déjà présents, 0 délégations`);
    const after = await api.prisma.delegation.findMany({
      select: { id: true, defaultCircuitId: true, version: true },
      orderBy: { id: 'asc' },
    });
    expect(after).toEqual(before);
  });

  it('ne déplace pas une délégation déjà rattachée et ne modifie pas un circuit existant', async () => {
    const sousse = await api.prisma.branch.findUniqueOrThrow({ where: { code: 'SOUSSE' } });
    const own = await api.prisma.circuit.create({
      data: { branchId: sousse.id, code: 'SOU-01', name: 'Circuit saisi à la main', zone: 'B' },
    });
    const other = await api.prisma.circuit.create({
      data: { branchId: sousse.id, code: 'SOU-99', name: 'Autre circuit', zone: 'C' },
    });
    const msaken = await api.prisma.delegation.findFirstOrThrow({
      where: { governorate: { code: 'SOUSSE' }, sourceName: 'Msaken' },
    });
    await api.prisma.delegation.update({
      where: { id: msaken.id },
      data: { defaultCircuitId: other.id },
    });

    await seedDemoCircuits(api.prisma, demo);

    const kept = await api.prisma.circuit.findUniqueOrThrow({ where: { id: own.id } });
    expect(kept).toMatchObject({ name: 'Circuit saisi à la main', zone: 'B' });
    expect(
      (await api.prisma.delegation.findUniqueOrThrow({ where: { id: msaken.id } }))
        .defaultCircuitId,
    ).toBe(other.id);
  });
});
