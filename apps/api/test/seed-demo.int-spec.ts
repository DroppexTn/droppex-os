// Test d'intégration : demande les services de développement (`pnpm infra:up`).
// Données de démo : circuits des 8 agences et rattachement des délégations (question n° 36, décision n° 65),
// un compte du personnel ou livreur par rôle livré (décisions n° 41 et 59).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seedDemoAccounts } from '../src/cli/demo/seed-demo-accounts.js';
import { readDemoCircuits, seedDemoCircuits } from '../src/cli/demo/seed-demo-circuits.js';
import { StorageService } from '../src/core/storage/storage.service.js';
import {
  isValidRib,
  legalIdentityProblems,
  requiredDocuments,
} from '../src/modules/accounts/domain/account-rules.js';
import { readDemoUsers, seedDemoUsers } from '../src/cli/demo/seed-demo-users.js';
import { SYSTEM_ROLES } from '../src/modules/identity/public/system-roles.js';
import {
  readJson,
  seedReference,
  type Branches,
  type ReferenceDelegations,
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

describe('seedDemoUsers', () => {
  const PASSWORD = 'Admin123??';
  const users = readDemoUsers();
  const signIn = (identifier: string, password = PASSWORD) =>
    call<{ status: string; accessToken?: string }>(api, 'POST', '/auth/login', {
      body: { identifier, password },
    });

  it("le fichier donne un compte par rôle d'agence dans chaque agence, 8 livreurs par agence, un compte par rôle global", () => {
    const { branches } = readJson<Branches>('geo/branches.json');
    const roles = SYSTEM_ROLES.filter(
      (r) => (r.audience === 'STAFF' || r.audience === 'DRIVER') && r.code !== 'SUPER_ADMIN',
    );
    const count = (role: string, branch?: string) =>
      users.users.filter(
        (u) => u.role === role && (branch ? u.branches.join() === branch : u.branches.length === 0),
      ).length;
    for (const role of roles) {
      if (role.scopeKind === 'GLOBAL') {
        expect(count(role.code), role.code).toBe(1);
        continue;
      }
      for (const branch of branches) {
        const expected = role.code === 'LIVREUR' ? 8 : 1;
        expect(count(role.code, branch.code), `${role.code} ${branch.code}`).toBe(expected);
      }
    }
    const emails = users.users.map((u) => u.email);
    expect(new Set(emails).size).toBe(emails.length);
    const phones = users.users.map((u) => u.phone);
    expect(new Set(phones).size).toBe(phones.length);
  });

  it('crée les comptes avec le périmètre imposé par le rôle, sans effet au second passage', async () => {
    expect(await seedDemoUsers(api.prisma, PASSWORD, users)).toEqual([
      `comptes de démo : ${users.users.length} créés, 0 déjà présents`,
    ]);
    expect(await seedDemoUsers(api.prisma, PASSWORD, users)).toEqual([
      `comptes de démo : 0 créés, ${users.users.length} déjà présents`,
    ]);

    // Chef Dépôt : une seule agence, connexion par e-mail ou téléphone
    const chef = users.users.find((u) => u.role === 'CHEF_DEPOT')!;
    const byEmail = await signIn(chef.email);
    expect(byEmail.body.status).toBe('AUTHENTICATED');
    expect((await signIn(chef.phone)).body.status).toBe('AUTHENTICATED');
    const me = await call<{ scope: { global: boolean; branchIds: string[] } }>(api, 'GET', '/me', {
      token: byEmail.body.accessToken,
    });
    const branch = await api.prisma.branch.findUniqueOrThrow({ where: { code: chef.branches[0] } });
    expect(me.body.scope).toMatchObject({ global: false, branchIds: [branch.id] });

    // Livreurs : 8 par agence ; Finance : global et 2FA (rôle sensible)
    const sfax = await api.prisma.branch.findUniqueOrThrow({ where: { code: 'SFAX' } });
    expect(
      await api.prisma.user.count({
        where: {
          roles: { some: { role: { code: 'LIVREUR' } } },
          scopes: { some: { scopeId: sfax.id } },
        },
      }),
    ).toBe(8);
    const finance = users.users.find((u) => u.role === 'FINANCE')!;
    expect((await signIn(finance.email)).body.status).toBe('MFA_REQUIRED');
  });

  it('ne modifie jamais un compte existant', async () => {
    const livreur = users.users.find((u) => u.role === 'LIVREUR')!;
    await seedDemoUsers(api.prisma, PASSWORD, users);
    const before = await api.prisma.user.findUniqueOrThrow({ where: { email: livreur.email } });
    await seedDemoUsers(api.prisma, 'Un autre mot de passe 2026', users);
    const after = await api.prisma.user.findUniqueOrThrow({ where: { email: livreur.email } });
    expect(after.passwordHash).toBe(before.passwordHash);
  });
});

describe('seedDemoAccounts', () => {
  const PASSWORD = 'Admin123??';
  const TODAY = '2026-12-15';
  const seedAll = async (count: number) => {
    await seedDemoCircuits(api.prisma, demo);
    await seedDemoUsers(api.prisma, PASSWORD);
    return seedDemoAccounts(api.prisma, api.app.get(StorageService), PASSWORD, {
      count,
      today: TODAY,
    });
  };

  it('crée des comptes conformes aux règles de création, sans effet au second passage', async () => {
    expect((await seedAll(30))[0]).toMatch(
      /^comptes clients de démo : 30 créés \(\d+ pièces\), 0 déjà présents$/,
    );
    expect(
      (
        await seedDemoAccounts(api.prisma, api.app.get(StorageService), PASSWORD, {
          count: 30,
          today: TODAY,
        })
      )[0],
    ).toMatch(/: 0 créés \(0 pièces\), 30 déjà présents$/);

    const accounts = await api.prisma.account.findMany({
      include: { pickupAddresses: true, documents: true },
    });
    expect(accounts).toHaveLength(30);
    for (const a of accounts) {
      // Décisions n° 73 et 74 : pièces légales selon le type fiscal, 18 ans révolus
      const birthDate = a.birthDate?.toISOString().slice(0, 10) ?? null;
      expect(
        legalIdentityProblems(
          { fiscalType: a.fiscalType, cin: a.cin, birthDate, rne: a.rne },
          TODAY,
        ),
      ).toEqual([]);
      // DS-07 §3.1, décision n° 97 : nombre de livraisons en Pack Prépayé seulement
      if (a.billingMode === 'PREPAID') expect([50, 100, 200]).toContain(a.prepaidBalance);
      else expect(a.prepaidBalance).toBeNull();
      // Décision n° 91 : RIB à clé juste en virement, vide en espèces
      if (a.payoutMethod === 'BANK_TRANSFER') expect(isValidRib(a.rib!)).toBe(true);
      else expect(a.rib).toBeNull();
      // Décision n° 88 : pièces exigées, fichiers rattachés au compte
      expect(a.documents.map((d) => d.kind).sort()).toEqual(
        requiredDocuments(a.fiscalType, a.payoutMethod).sort(),
      );
      const files = await api.prisma.file.findMany({
        where: { id: { in: a.documents.map((d) => d.fileId) } },
      });
      expect(files.every((f) => f.linkedId === a.id && f.purpose === 'ACCOUNT_DOCUMENT')).toBe(
        true,
      );
      // Décision n° 65 : délégation desservie par un circuit de l'agence du compte
      const delegation = await api.prisma.delegation.findUniqueOrThrow({
        where: { id: a.delegationId },
        include: { defaultCircuit: true },
      });
      expect(delegation.defaultCircuit?.branchId).toBe(a.branchId);
      // Décision n° 93 : commercial responsable de l'agence
      const rep = await api.prisma.user.findUniqueOrThrow({
        where: { id: a.salesRepId! },
        include: { scopes: true, roles: { include: { role: true } } },
      });
      expect(rep.roles.map((r) => r.role.code)).toContain('COMMERCIAL');
      expect(rep.scopes.map((sc) => sc.scopeId)).toContain(a.branchId);
      // DS-03 §1.1 : une seule adresse de ramassage en Lite
      if (a.offer === 'LITE') expect(a.pickupAddresses).toHaveLength(1);
    }

    // Décision n° 98 : e-mail facultatif, un compte sur dix sans e-mail ; son propriétaire non plus
    const withoutEmail = accounts.filter((a) => a.email === null);
    expect(withoutEmail.length).toBeGreaterThan(0);
    for (const a of withoutEmail) {
      const owner = await api.prisma.user.findFirstOrThrow({
        where: { scopes: { some: { scopeId: a.id } } },
      });
      expect(owner.email).toBeNull();
      expect(owner.phone).toBe(a.phone1);
    }

    // Propriétaire : rôle selon l'offre, périmètre du compte, connexion avec le mot de passe du seed
    const active = accounts.find((a) => a.status === 'ACTIVE' && a.email !== null)!;
    const owner = await api.prisma.user.findUniqueOrThrow({
      where: { email: active.email! },
      include: { scopes: true, roles: { include: { role: true } } },
    });
    expect(owner.audience).toBe('MERCHANT');
    expect(owner.roles[0]!.role.code).toBe(active.offer === 'PRO' ? 'PRO_GERANT' : 'MARCHAND_LITE');
    expect(owner.scopes).toMatchObject([{ scopeType: 'ACCOUNT', scopeId: active.id }]);
    const login = await call<{ status: string }>(api, 'POST', '/auth/login', {
      body: { identifier: active.email!, password: PASSWORD },
    });
    expect(login.body.status).toBe('AUTHENTICATED');
  });
});
