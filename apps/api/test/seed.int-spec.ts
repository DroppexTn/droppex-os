// Test d'intégration : demande les services de développement (`pnpm infra:up`).
// Seed des agences, des zones de livraison et des comptes par défaut (décisions n° 40 à 42).
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { checkCoverage, seedDefaultUsers, seedReference } from '../src/cli/seed-reference.js';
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

const activeZones = { archivedAt: null };

const branchOf = async (governorateCode: string) => {
  const zones = await api.prisma.delegation.findMany({
    where: { governorate: { code: governorateCode }, ...activeZones },
    include: { branch: true },
  });
  return [...new Set(zones.map((d) => d.branch?.code))];
};

const zone = (governorateCode: string, name: string) =>
  api.prisma.delegation.findFirstOrThrow({
    where: { governorate: { code: governorateCode }, name, ...activeZones },
    include: { branch: true },
  });

describe('décision n° 40 : les 8 agences Droppex', () => {
  it('crée les 8 agences, Sousse en HUB, et rattache chaque zone à l’agence de son gouvernorat', async () => {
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
    expect(await api.prisma.delegation.count({ where: { branchId: null, ...activeZones } })).toBe(
      0,
    );
    expect(await branchOf('SFAX')).toEqual(['SFAX']); // Sfax
    expect(await branchOf('KAIROUAN')).toEqual(['SOUSSE']); // Kairouan
    expect(await branchOf('BIZERTE')).toEqual(['TUNIS']); // Bizerte
    expect(await branchOf('GABES')).toEqual(['MEDENINE']); // Gabès
    expect(await branchOf('KASSERINE')).toEqual(['BOUZID']); // Kasserine
    expect(await branchOf('ARIANA')).toEqual(['TUNIS']); // Ariana
    expect(await branchOf('BEJA')).toEqual(['JENDOUBA']); // Béja
  });

  it('est idempotent et ne remplace pas un rattachement modifié par l’administrateur', async () => {
    await seedReference(api.prisma);
    const sfax = await api.prisma.branch.findUniqueOrThrow({ where: { code: 'SFAX' } });
    const kairouan = await zone('KAIROUAN', 'Kairouan Nord');
    await api.prisma.delegation.update({ where: { id: kairouan.id }, data: { branchId: sfax.id } });
    await api.prisma.branch.update({
      where: { code: 'SOUSSE' },
      data: { address: 'Adresse saisie' },
    });

    const report = await seedReference(api.prisma);
    expect(report).toContain('8 agences, 0 zones rattachées');
    expect(report[0]).toMatch(/\(0 créées\)$/);
    expect(await api.prisma.branch.count()).toBe(8);
    expect((await zone('KAIROUAN', 'Kairouan Nord')).branchId).toBe(sfax.id);
    expect((await api.prisma.branch.findUniqueOrThrow({ where: { code: 'SOUSSE' } })).address).toBe(
      'Adresse saisie',
    );
  });

  it('refuse un fichier où un gouvernorat est sans agence, couvert deux fois ou mal rattaché', () => {
    const zones = {
      governorates: [
        { name: 'Tunis', depot: 'TUNIS', zones: [] },
        { name: 'Sfax', depot: 'SFAX', zones: [] },
      ],
    };
    const agency = (code: string, governorates: string[]) => ({
      code,
      name: code,
      kind: 'AGENCY' as const,
      governorates,
    });
    expect(() => checkCoverage(zones, { branches: [agency('TUNIS', ['TUNIS'])] })).toThrow(/Sfax/);
    expect(() =>
      checkCoverage(zones, {
        branches: [agency('TUNIS', ['TUNIS', 'SFAX']), agency('SFAX', ['SFAX'])],
      }),
    ).toThrow(/Sfax \(SFAX\) : TUNIS, SFAX/);
    expect(() => checkCoverage(zones, { branches: [agency('TUNIS', ['TUNIS', 'SFAX'])] })).toThrow(
      /Sfax \(SFAX\) : dépôt SFAX mais agence TUNIS/,
    );
  });
});

describe('décision n° 42 : zones et délais de la liste officielle', () => {
  it('charge les zones avec leur délai structuré et le libellé d’origine', async () => {
    await seedReference(api.prisma);
    expect(await api.prisma.delegation.count({ where: activeZones })).toBe(323);
    expect(await zone('SFAX', 'Kerkennah')).toMatchObject({
      deliveryDelayKind: 'WEEKLY',
      deliveryDelayLabel: '1 fois/semaine',
      branch: { code: 'SFAX' },
    });
    expect(Number((await zone('SFAX', 'Kerkennah')).deliveriesPerWeek)).toBe(1);
    expect(Number((await zone('TATAOUINE', 'Remada')).deliveriesPerWeek)).toBe(0.5);
    expect(await zone('KASSERINE', 'Hassi El Ferid')).toMatchObject({
      deliveryDelayKind: 'OUT_OF_ZONE',
    });
    expect(await zone('MAHDIA', 'Melloulech')).toMatchObject({
      deliveryDelayKind: 'HOURS',
      deliveryMinHours: 48,
      deliveryMaxHours: 48,
    });
    expect(await zone('MEDENINE', 'Midoun')).toMatchObject({
      deliveryMinHours: 24,
      deliveryMaxHours: 48,
    });
    // Version corrigée : Ariana et Béja ont leurs zones et leurs délais ; aucune zone sans délai
    expect(await zone('ARIANA', 'Ennasr 1')).toMatchObject({
      deliveryMinHours: 24,
      deliveryMaxHours: 24,
    });
    expect(await zone('BEJA', 'Testour')).toMatchObject({ deliveryMinHours: 48 });
    expect(
      await api.prisma.delegation.count({
        where: { deliveryDelayKind: 'UNDEFINED', ...activeZones },
      }),
    ).toBe(0);
  });

  it('une seule zone par nom, au bon gouvernorat', async () => {
    await seedReference(api.prisma);
    const count = (name: string) =>
      api.prisma.delegation.count({
        where: { name: { equals: name, mode: 'insensitive' }, ...activeZones },
      });
    expect(await count('Mourouj 2')).toBe(1);
    expect((await zone('BEN_AROUS', 'Mourouj 2')).branch?.code).toBe('TUNIS');
    expect(await count('Bou Ficha')).toBe(1);
    expect(await count('Kondar')).toBe(1);
    expect((await zone('SOUSSE', 'Kondar')).branch?.code).toBe('SOUSSE');
    expect(await count('Montplaisir')).toBe(1);
  });

  it('décision n° 64 : ne touche pas une zone absente de la liste', async () => {
    await seedReference(api.prisma);
    const tunis = await api.prisma.governorate.findUniqueOrThrow({ where: { code: 'TUNIS' } });
    const name = `Zone ajoutée ${randomUUID()}`;
    const added = await api.prisma.delegation.create({
      data: { governorateId: tunis.id, name, sourceName: name },
    });
    const report = await seedReference(api.prisma);
    expect(report[0]).toMatch(/\(0 créées\)$/);
    const kept = await api.prisma.delegation.findUniqueOrThrow({ where: { id: added.id } });
    expect(kept.archivedAt).toBeNull();
    // Base de test seulement : la zone créée pour ce test ne reste pas
    await api.prisma.delegation.delete({ where: { id: added.id } });
  });

  it('décision n° 64 : garde le nom et le délai modifiés par l’administrateur', async () => {
    await seedReference(api.prisma);
    const kerkennah = await zone('SFAX', 'Kerkennah');
    const sfax = await api.prisma.governorate.findUniqueOrThrow({ where: { code: 'SFAX' } });
    await api.prisma.governorate.update({ where: { id: sfax.id }, data: { name: 'Sfax Ville' } });
    await api.prisma.delegation.update({
      where: { id: kerkennah.id },
      data: {
        name: 'Îles Kerkennah',
        deliveryDelayKind: 'HOURS',
        deliveryMinHours: 72,
        deliveryMaxHours: 72,
        deliveriesPerWeek: null,
        deliveryDelayLabel: null,
      },
    });
    try {
      const report = await seedReference(api.prisma);
      expect(report[0]).toMatch(/\(0 créées\)$/);
      expect(
        await api.prisma.delegation.count({ where: { governorateId: sfax.id, name: 'Kerkennah' } }),
      ).toBe(0);
      expect(
        await api.prisma.delegation.findUniqueOrThrow({ where: { id: kerkennah.id } }),
      ).toMatchObject({
        name: 'Îles Kerkennah',
        sourceName: 'Kerkennah',
        deliveryDelayKind: 'HOURS',
        deliveryMinHours: 72,
        archivedAt: null,
      });
      expect(
        (await api.prisma.governorate.findUniqueOrThrow({ where: { id: sfax.id } })).name,
      ).toBe('Sfax Ville');
    } finally {
      await api.prisma.governorate.update({ where: { id: sfax.id }, data: { name: sfax.name } });
      await api.prisma.delegation.update({
        where: { id: kerkennah.id },
        data: {
          name: kerkennah.name,
          deliveryDelayKind: kerkennah.deliveryDelayKind,
          deliveryMinHours: kerkennah.deliveryMinHours,
          deliveryMaxHours: kerkennah.deliveryMaxHours,
          deliveriesPerWeek: kerkennah.deliveriesPerWeek,
          deliveryDelayLabel: kerkennah.deliveryDelayLabel,
        },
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
