// Test d'intégration : demande les services de développement (`pnpm infra:up`).
// Seed des agences, des délégations et des comptes par défaut (décisions n° 40 à 42, 65).
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  checkBranchCodes,
  DEFAULT_ADMIN_EMAIL,
  seedDefaultAdmin,
  seedReference,
} from '../src/cli/seed-reference.js';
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

describe('décision n° 41 (révisée le 15/12/2026) : seul le compte admin', () => {
  const DEFAULT_PASSWORD = 'Admin123??';
  const signIn = (identifier: string, password = DEFAULT_PASSWORD) =>
    call<{ status: string; accessToken?: string }>(api, 'POST', '/auth/login', {
      body: { identifier, password },
    });

  it('crée le Super Admin global avec la 2FA, et aucun autre compte', async () => {
    await seedReference(api.prisma);
    expect(await seedDefaultAdmin(api.prisma, DEFAULT_PASSWORD)).toEqual(['compte admin créé']);
    expect(await api.prisma.user.count()).toBe(1);
    // Super Admin : code de vérification envoyé par e-mail (DAT §10, décision n° 48)
    expect((await signIn(DEFAULT_ADMIN_EMAIL)).body.status).toBe('MFA_REQUIRED');
    const admin = await api.prisma.user.findUniqueOrThrow({
      where: { email: DEFAULT_ADMIN_EMAIL },
      include: { scopes: true, roles: { include: { role: true } } },
    });
    expect(admin.scopes.map((s) => s.scopeType)).toEqual(['GLOBAL']);
    expect(admin.roles.map((r) => r.role.code)).toEqual(['SUPER_ADMIN']);
  });

  it('relancer le seed ne remplace jamais le mot de passe', async () => {
    await seedReference(api.prisma);
    await seedDefaultAdmin(api.prisma, DEFAULT_PASSWORD);
    const before = await api.prisma.user.findUniqueOrThrow({
      where: { email: DEFAULT_ADMIN_EMAIL },
    });
    expect(await seedDefaultAdmin(api.prisma, 'Un autre mot de passe 2026')).toEqual([
      'compte admin déjà présent',
    ]);
    const after = await api.prisma.user.findUniqueOrThrow({
      where: { email: DEFAULT_ADMIN_EMAIL },
    });
    expect(after.passwordHash).toBe(before.passwordHash);
  });
});
