import { readFileSync } from 'node:fs';
import { hash } from '@node-rs/argon2';
import type { PrismaClient } from '../generated/prisma/client.js';
import { READABLE_CODE, toCode } from '../modules/geo/domain/geo.js';
import { defaultMfaFor } from '../modules/identity/domain/mfa-default.js';
import { FEATURE_KEYS } from '../modules/identity/public/permissions.js';
import { SYSTEM_ROLES } from '../modules/identity/public/system-roles.js';

export interface ReferenceDelegations {
  governorates: {
    /** Le code lisible se déduit du nom (toCode, décision n° 44) */
    name: string;
    delegations: string[];
  }[];
}
export interface Branches {
  branches: { code: string; name: string; kind: 'HUB' | 'AGENCY' }[];
}

export const readJson = <T>(path: string): T =>
  JSON.parse(readFileSync(new URL(`../../prisma/seed/${path}`, import.meta.url), 'utf8')) as T;

/** Codes d'agence en nom complet (décision n° 44) ; sinon, erreur. */
export function checkBranchCodes({ branches }: Branches): void {
  const invalid = branches.filter((b) => !READABLE_CODE.test(b.code)).map((b) => b.code);
  if (invalid.length > 0) {
    throw new Error(
      `Codes d'agence invalides (nom complet en MAJUSCULES et tiret bas attendu) : ${invalid.join(', ')}`,
    );
  }
}

/**
 * Données de référence (DAT §6 « prisma/seed »), dans tous les environnements : 24 gouvernorats et
 * leurs délégations (liste officielle Droppex, décision n° 42), les 8 agences (décision n° 40), les
 * rôles livrés et leurs droits (création seule : un rôle modifié par l'administration des accès n'est
 * jamais remplacé, décision n° 50). Idempotent.
 * Gouvernorats et délégations : création seule, la base fait foi une fois chargée (décision n° 64).
 * Un nom modifié par l'administrateur n'est jamais remis, une délégation absente de la liste n'est pas
 * archivée ; elle est retrouvée par son nom d'origine (`sourceName`) même renommée. Les délégations
 * naissent sans circuit : leur agence vient du circuit choisi ensuite (décision n° 65). Une adresse
 * d'agence saisie par l'administrateur n'est jamais remplacée.
 */
export async function seedReference(
  prisma: PrismaClient,
  { delegationsFile = 'geo/delegations.json' } = {},
): Promise<string[]> {
  const report: string[] = [];
  const reference = readJson<ReferenceDelegations>(delegationsFile);
  const { branches } = readJson<Branches>('geo/branches.json');
  checkBranchCodes({ branches });

  let created = 0;
  let total = 0;
  const skipped: string[] = [];
  for (const governorate of reference.governorates) {
    const code = toCode(governorate.name);
    const row = await prisma.governorate.upsert({
      where: { code },
      create: { code, name: governorate.name },
      update: {},
    });
    for (const name of governorate.delegations) {
      total++;
      const bySource = { governorateId_sourceName: { governorateId: row.id, sourceName: name } };
      if (await prisma.delegation.findUnique({ where: bySource, select: { id: true } })) continue;
      // Nom déjà donné par l'administrateur à une autre délégation : signalé, jamais écrasé
      const byName = { governorateId_name: { governorateId: row.id, name } };
      if (await prisma.delegation.findUnique({ where: byName, select: { id: true } })) {
        skipped.push(`${governorate.name} / ${name}`);
        continue;
      }
      await prisma.delegation.create({ data: { governorateId: row.id, name, sourceName: name } });
      created++;
    }
  }
  report.push(
    `${reference.governorates.length} gouvernorats, ${total} délégations (${created} créées)`,
  );
  if (skipped.length > 0) {
    report.push(`délégations non créées, nom déjà pris : ${skipped.join(' ; ')}`);
  }

  for (const branch of branches) {
    await prisma.branch.upsert({
      where: { code: branch.code },
      create: { code: branch.code, name: branch.name, kind: branch.kind },
      update: { name: branch.name, kind: branch.kind },
    });
  }
  report.push(`${branches.length} agences`);

  // Rôles livrés : création seule (décision n° 50). Nom, double authentification et droits sont ensuite
  // gérés par l'administration des accès (`/admin/roles`) et ne sont jamais remplacés ici. Une fonction
  // ajoutée au catalogue reçoit le niveau livré (HIDDEN si la matrice n'est pas transcrite) ; une ligne
  // existante, même HIDDEN, est gardée.
  let rolesCreated = 0;
  let grantsAdded = 0;
  for (const role of SYSTEM_ROLES) {
    let saved = await prisma.role.findUnique({ where: { code: role.code } });
    if (!saved) {
      saved = await prisma.role.create({
        data: {
          code: role.code,
          name: role.name,
          audience: role.audience,
          isSystem: true,
          mfaRequired: role.mfaRequired,
          scopeKind: role.scopeKind,
        },
      });
      rolesCreated++;
    }
    const { count } = await prisma.rolePermission.createMany({
      data: FEATURE_KEYS.map((featureKey) => ({
        roleId: saved.id,
        featureKey,
        level: role.permissions[featureKey] ?? 'HIDDEN',
      })),
      skipDuplicates: true,
    });
    grantsAdded += count;
  }
  report.push(
    `${SYSTEM_ROLES.length} rôles livrés (${rolesCreated} créés, ${grantsAdded} droits ajoutés), ${FEATURE_KEYS.length} fonctions au catalogue`,
  );
  return report;
}

/** Rôles du personnel qui reçoivent un compte par défaut (les marchands et Offices attendent leurs modules). */
const DEFAULT_ACCOUNT_AUDIENCES = new Set(['STAFF', 'DRIVER']);
/** Agence des comptes par défaut à périmètre agence : le hub de Sousse (décision n° 41). */
const DEFAULT_BRANCH_CODE = 'SOUSSE';

/** E-mail d'un compte par défaut : admin@droppex.com, sinon le code du rôle (chef-depot@droppex.com). */
export function defaultEmail(roleCode: string): string {
  return roleCode === 'SUPER_ADMIN'
    ? 'admin@droppex.com'
    : `${roleCode.toLowerCase().replaceAll('_', '-')}@droppex.com`;
}

/**
 * Comptes par défaut (décision n° 41, risque accepté) : un Super Admin et un compte par rôle du
 * personnel, rattachés au hub de Sousse quand le rôle travaille sur une agence. Un compte existant
 * n'est **jamais** modifié : un mot de passe changé reste changé. La 2FA est activée pour les rôles
 * sensibles (Super Admin, Caissier général, Finance, Gestionnaire Parc, Directeur Commercial, RH ;
 * code envoyé par e-mail, décisions n° 48, 55 et 56).
 */
export async function seedDefaultUsers(prisma: PrismaClient, password: string): Promise<string[]> {
  const hub = await prisma.branch.findUniqueOrThrow({ where: { code: DEFAULT_BRANCH_CODE } });
  // Mêmes réglages argon2id que PasswordHasher (module identity)
  const passwordHash = await hash(password, {
    algorithm: 2,
    memoryCost: 19_456,
    timeCost: 2,
    parallelism: 1,
  });
  let created = 0;
  for (const role of SYSTEM_ROLES.filter((r) => DEFAULT_ACCOUNT_AUDIENCES.has(r.audience))) {
    const email = defaultEmail(role.code);
    if (await prisma.user.findUnique({ where: { email } })) continue;
    const savedRole = await prisma.role.findUniqueOrThrow({ where: { code: role.code } });
    const branchScope = { scopeType: 'BRANCH' as const, scopeId: hub.id };
    // Périmètre imposé par le rôle (décision n° 59) : Global, ou le hub de Sousse pour une ou
    // plusieurs agences (livreurs compris)
    const scopes = role.scopeKind === 'GLOBAL' ? [{ scopeType: 'GLOBAL' as const }] : [branchScope];
    await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          audience: role.audience,
          email,
          displayName: role.name,
          passwordHash,
          mfaEnabled: defaultMfaFor([savedRole]),
          roles: { create: { roleId: savedRole.id } },
          scopes: { create: scopes },
        },
      });
      await tx.auditLog.create({
        data: {
          action: 'identity.user.created',
          targetType: 'user',
          targetId: user.id,
          after: { role: role.code, scope: scopes.map((s) => s.scopeType), via: 'seed' },
        },
      });
    });
    created++;
  }
  return [`${created} comptes par défaut créés`];
}
