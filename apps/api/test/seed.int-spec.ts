// Test d'intégration : demande les services de développement (`pnpm infra:up`).
// Seed des agences et du rattachement des délégations (décision n° 40).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { checkCoverage, seedReference } from '../src/cli/seed-reference.js';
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
});

const branchOf = async (governorateCode: string) => {
  const delegations = await api.prisma.delegation.findMany({
    where: { governorate: { code: governorateCode } },
    include: { branch: true },
  });
  return [...new Set(delegations.map((d) => d.branch?.code))];
};

describe('décision n° 40 : les 8 agences Droppex', () => {
  it('crée les 8 agences, Sousse en HUB, et rattache chaque délégation à l’agence de son gouvernorat', async () => {
    await seedReference(api.prisma);
    const branches = await api.prisma.branch.findMany({ orderBy: { code: 'asc' } });
    expect(branches.map((b) => b.code)).toEqual([
      'GAF',
      'JEN',
      'MED',
      'NAB',
      'SBZ',
      'SFX',
      'SOU',
      'TUN',
    ]);
    expect(branches.filter((b) => b.kind === 'HUB').map((b) => b.code)).toEqual(['SOU']);
    expect(await api.prisma.delegation.count({ where: { branchId: null } })).toBe(0);
    expect(await branchOf('51')).toEqual(['SFX']); // Sfax
    expect(await branchOf('61')).toEqual(['SOU']); // Kairouan
    expect(await branchOf('23')).toEqual(['TUN']); // Bizerte
    expect(await branchOf('71')).toEqual(['MED']); // Gabès
    expect(await branchOf('62')).toEqual(['SBZ']); // Kasserine
  });

  it('est idempotent et ne remplace pas un rattachement modifié par l’administrateur', async () => {
    await seedReference(api.prisma);
    const sfax = await api.prisma.branch.findUniqueOrThrow({ where: { code: 'SFX' } });
    const delegation = await api.prisma.delegation.findFirstOrThrow({
      where: { governorate: { code: '61' } },
    });
    await api.prisma.delegation.update({
      where: { id: delegation.id },
      data: { branchId: sfax.id },
    });
    await api.prisma.branch.update({ where: { code: 'SOU' }, data: { address: 'Adresse saisie' } });

    const report = await seedReference(api.prisma);
    expect(report).toContain('8 agences, 0 délégations rattachées');
    expect(await api.prisma.branch.count()).toBe(8);
    expect(
      (await api.prisma.delegation.findUniqueOrThrow({ where: { id: delegation.id } })).branchId,
    ).toBe(sfax.id);
    expect((await api.prisma.branch.findUniqueOrThrow({ where: { code: 'SOU' } })).address).toBe(
      'Adresse saisie',
    );
  });

  it('refuse un fichier où un gouvernorat est sans agence ou couvert deux fois', () => {
    const divisions = {
      governorates: [
        { code: '11', name: 'Tunis', delegations: [] },
        { code: '51', name: 'Sfax', delegations: [] },
      ],
    };
    expect(() =>
      checkCoverage(divisions, {
        branches: [{ code: 'TUN', name: 'T', kind: 'AGENCY', governorates: ['11'] }],
      }),
    ).toThrow(/Sfax/);
    expect(() =>
      checkCoverage(divisions, {
        branches: [
          { code: 'TUN', name: 'T', kind: 'AGENCY', governorates: ['11', '51'] },
          { code: 'SFX', name: 'S', kind: 'AGENCY', governorates: ['51'] },
        ],
      }),
    ).toThrow(/Sfax \(51\) : TUN, SFX/);
  });
});
