// Test d'intégration : demande les services de développement (`pnpm infra:up`).
// Seed des agences, des délégations et des comptes par défaut (décisions n° 40 à 42, 65).
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { checkBranchCodes, seedDefaultUsers, seedReference } from '../src/cli/seed-reference.js';
import { call, resetData, startApi, type TestApi } from './helpers.js';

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

const active = { archivedAt: null };

const delegation = (governorateCode: string, name: string) =>
  api.prisma.delegation.findFirstOrThrow({
    where: { governorate: { code: governorateCode }, name, ...active },
  });

describe('décision n° 40 : les 8 agences Droppex', () => {
  it('crée les 8 agences, Sousse en HUB', async () => {
    await seedReference(api.prisma);
    const branches = await api.prisma.branch.findMany({ orderBy: { code: 'asc' } });
    expect(branches.map((b) => b.code)).toEqual([
      'BOUZID',
      'GAFSA',
      'JENDOUBA',
      'MEDENINE',
      'NABEUL',
      'SFAX',
      'SOUSSE',
      'TUNIS',
    ]);
    expect(branches.filter((b) => b.kind === 'HUB').map((b) => b.code)).toEqual(['SOUSSE']);
  });

  it('est idempotent et ne remplace pas une adresse saisie par l’administrateur', async () => {
    await seedReference(api.prisma);
    await api.prisma.branch.update({
      where: { code: 'SOUSSE' },
      data: { address: 'Adresse saisie' },
    });

    const report = await seedReference(api.prisma);
    expect(report).toContain('8 agences');
    expect(report[0]).toMatch(/\(0 créées\)$/);
    expect(await api.prisma.branch.count()).toBe(8);
    expect((await api.prisma.branch.findUniqueOrThrow({ where: { code: 'SOUSSE' } })).address).toBe(
      'Adresse saisie',
    );
  });

  it('refuse un code d’agence abrégé (décision n° 44)', () => {
    const agency = (code: string) => ({ code, name: code, kind: 'AGENCY' as const });
    expect(() => checkBranchCodes({ branches: [agency('TUNIS'), agency('SB')] })).not.toThrow();
    expect(() => checkBranchCodes({ branches: [agency('Sfax-1')] })).toThrow(/Sfax-1/);
  });
});

describe('décisions n° 42 et 65 : délégations de la liste officielle', () => {
  it('charge les 323 délégations, sans circuit donc sans agence', async () => {
    await seedReference(api.prisma);
    expect(await api.prisma.delegation.count({ where: active })).toBe(323);
    expect(await delegation('SFAX', 'Kerkennah')).toMatchObject({
      sourceName: 'Kerkennah',
      defaultCircuitId: null,
    });
    // Version corrigée : Ariana et Béja ont leurs délégations
    await delegation('ARIANA', 'Ennasr 1');
    await delegation('BEJA', 'Testour');
  });

  it('une seule délégation par nom, au bon gouvernorat', async () => {
    await seedReference(api.prisma);
    const count = (name: string) =>
      api.prisma.delegation.count({
        where: { name: { equals: name, mode: 'insensitive' }, ...active },
      });
    expect(await count('Mourouj 2')).toBe(1);
    await delegation('BEN_AROUS', 'Mourouj 2');
    expect(await count('Bou Ficha')).toBe(1);
    expect(await count('Kondar')).toBe(1);
    await delegation('SOUSSE', 'Kondar');
    expect(await count('Montplaisir')).toBe(1);
  });

  it('décision n° 64 : ne touche pas une délégation absente de la liste', async () => {
    await seedReference(api.prisma);
    const tunis = await api.prisma.governorate.findUniqueOrThrow({ where: { code: 'TUNIS' } });
    const name = `Délégation ajoutée ${randomUUID()}`;
    const added = await api.prisma.delegation.create({
      data: { governorateId: tunis.id, name, sourceName: name },
    });
    const report = await seedReference(api.prisma);
    expect(report[0]).toMatch(/\(0 créées\)$/);
    const kept = await api.prisma.delegation.findUniqueOrThrow({ where: { id: added.id } });
    expect(kept.archivedAt).toBeNull();
    // Base de test seulement : la délégation créée pour ce test ne reste pas
    await api.prisma.delegation.delete({ where: { id: added.id } });
  });

  it('décision n° 64 : garde le nom modifié par l’administrateur', async () => {
    await seedReference(api.prisma);
    const kerkennah = await delegation('SFAX', 'Kerkennah');
    const sfax = await api.prisma.governorate.findUniqueOrThrow({ where: { code: 'SFAX' } });
    await api.prisma.governorate.update({ where: { id: sfax.id }, data: { name: 'Sfax Ville' } });
    await api.prisma.delegation.update({
      where: { id: kerkennah.id },
      data: { name: 'Îles Kerkennah' },
    });
    try {
      const report = await seedReference(api.prisma);
      expect(report[0]).toMatch(/\(0 créées\)$/);
      expect(
        await api.prisma.delegation.count({ where: { governorateId: sfax.id, name: 'Kerkennah' } }),
      ).toBe(0);
      expect(
        await api.prisma.delegation.findUniqueOrThrow({ where: { id: kerkennah.id } }),
      ).toMatchObject({ name: 'Îles Kerkennah', sourceName: 'Kerkennah', archivedAt: null });
      expect(
        (await api.prisma.governorate.findUniqueOrThrow({ where: { id: sfax.id } })).name,
      ).toBe('Sfax Ville');
    } finally {
      await api.prisma.governorate.update({ where: { id: sfax.id }, data: { name: sfax.name } });
      await api.prisma.delegation.update({
        where: { id: kerkennah.id },
        data: { name: kerkennah.name },
      });
    }
  });
});

describe('décision n° 41 : comptes par défaut', () => {
  const DEFAULT_PASSWORD = 'Admin123??';
  const signIn = (identifier: string, password = DEFAULT_PASSWORD) =>
    call<{ status: string; accessToken?: string }>(api, 'POST', '/auth/login', {
      body: { identifier, password },
    });

  it('crée le Super Admin et un compte par rôle du personnel, rattachés selon leur périmètre', async () => {
    await seedReference(api.prisma);
    expect(await seedDefaultUsers(api.prisma, DEFAULT_PASSWORD)).toEqual([
      '15 comptes par défaut créés',
    ]);

    // Super Admin : code de vérification envoyé par e-mail (DAT §10, décision n° 48)
    expect((await signIn('admin@droppex.com')).body.status).toBe('MFA_REQUIRED');

    // Chef Dépôt : agence de Sousse, matrice Ops
    const chef = await signIn('chef-depot@droppex.com');
    expect(chef.body.status).toBe('AUTHENTICATED');
    const me = await call<{ scope: { branchIds: string[] }; permissions: Record<string, string> }>(
      api,
      'GET',
      '/me',
      { token: chef.body.accessToken },
    );
    const sousse = await api.prisma.branch.findUniqueOrThrow({ where: { code: 'SOUSSE' } });
    expect(me.body.scope.branchIds).toEqual([sousse.id]);
    expect(me.body.permissions['ops.circuits']).toBe('APPROVE');

    // Livreur : agence ; Finance : global et double authentification
    const livreur = await signIn('livreur@droppex.com');
    const livreurMe = await call<{ scope: { global: boolean; branchIds: string[] } }>(
      api,
      'GET',
      '/me',
      {
        token: livreur.body.accessToken,
      },
    );
    // Livreur : rattaché au hub de Sousse
    expect(livreurMe.body.scope).toMatchObject({ global: false, branchIds: [sousse.id] });
    expect((await signIn('finance@droppex.com')).body.status).toBe('MFA_REQUIRED');
  });

  it('relancer le seed ne remplace jamais un mot de passe changé', async () => {
    await seedReference(api.prisma);
    await seedDefaultUsers(api.prisma, DEFAULT_PASSWORD);
    const chef = await signIn('magasinier@droppex.com');
    const newPassword = 'Un nouveau mot de passe solide 2026';
    const changed = await call(api, 'POST', '/auth/password', {
      token: chef.body.accessToken,
      body: { currentPassword: DEFAULT_PASSWORD, newPassword },
    });
    expect(changed.status).toBe(200);

    expect(await seedDefaultUsers(api.prisma, DEFAULT_PASSWORD)).toEqual([
      '0 comptes par défaut créés',
    ]);
    expect((await signIn('magasinier@droppex.com')).status).toBe(401);
    expect((await signIn('magasinier@droppex.com', newPassword)).body.status).toBe('AUTHENTICATED');
  });
});
