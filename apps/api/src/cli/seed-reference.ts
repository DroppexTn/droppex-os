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

  // Types de marchandise (OP-14, décision n° 111) : liste de DS-03 §4.2, création seule (libellés
  // et ordre repris du fichier tant que la ligne n'a pas été modifiée par un écran : il n'y en a pas)
  const { goodsTypes } = readJson<GoodsTypes>('shipments/goods-types.json');
  for (const [index, goodsType] of goodsTypes.entries()) {
    await prisma.goodsType.upsert({
      where: { code: goodsType.code },
      create: { ...goodsType, sort: index + 1 },
      update: {},
    });
  }
  report.push(`${goodsTypes.length} types de marchandise`);
  return report;
}

export interface GoodsTypes {
  goodsTypes: { code: string; nameFr: string; nameEn: string; nameAr: string }[];
}

/** E-mail du seul compte créé par le seed : le Super Admin (décision n° 41, révisée le 15/12/2026). */
export const DEFAULT_ADMIN_EMAIL = 'admin@droppex.com';

/** Empreinte argon2id d'un mot de passe : mêmes réglages que PasswordHasher (module identity). */
export function hashSeedPassword(password: string): Promise<string> {
  return hash(password, { algorithm: 2, memoryCost: 19_456, timeCost: 2, parallelism: 1 });
}

/**
 * Compte par défaut (décision n° 41, risque accepté ; révisée le 15/12/2026) : le **Super Admin seul**,
 * global, 2FA activée (rôle sensible, code envoyé par e-mail, décisions n° 48, 55 et 56). Les comptes
 * du personnel et des livreurs viennent des données de démo (`pnpm db:seed:demo`), jamais du seed.
 * Un compte existant n'est **jamais** modifié : un mot de passe changé reste changé.
 */
export async function seedDefaultAdmin(prisma: PrismaClient, password: string): Promise<string[]> {
  if (await prisma.user.findUnique({ where: { email: DEFAULT_ADMIN_EMAIL } })) {
    return ['compte admin déjà présent'];
  }
  const role = await prisma.role.findUniqueOrThrow({ where: { code: 'SUPER_ADMIN' } });
  const passwordHash = await hashSeedPassword(password);
  await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        audience: role.audience,
        email: DEFAULT_ADMIN_EMAIL,
        displayName: role.name,
        passwordHash,
        mfaEnabled: defaultMfaFor([role]),
        roles: { create: { roleId: role.id } },
        scopes: { create: [{ scopeType: 'GLOBAL' }] },
      },
    });
    await tx.auditLog.create({
      data: {
        action: 'identity.user.created',
        targetType: 'user',
        targetId: user.id,
        after: { role: role.code, scope: ['GLOBAL'], via: 'seed' },
      },
    });
  });
  return ['compte admin créé'];
}
