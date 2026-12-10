import { readFileSync } from 'node:fs';
import { hash } from '@node-rs/argon2';
import type { PrismaClient } from '../generated/prisma/client.js';
import { parseDelay } from '../modules/geo/domain/delivery-delay.js';
import { READABLE_CODE, toCode } from '../modules/geo/domain/geo.js';
import { defaultMfaFor } from '../modules/identity/domain/mfa-default.js';
import { FEATURE_KEYS } from '../modules/identity/public/permissions.js';
import { SYSTEM_ROLES } from '../modules/identity/public/system-roles.js';

export interface DeliveryZones {
  governorates: {
    /** Code INS ; le code lisible se déduit du nom (toCode, décision n° 44) */
    insCode: string;
    name: string;
    /** Code de l'agence (dépôt) qui dessert le gouvernorat */
    depot: string;
    zones: { name: string; delay: string | null }[];
  }[];
}
export interface Branches {
  branches: { code: string; name: string; kind: 'HUB' | 'AGENCY'; governorates: string[] }[];
}

const readJson = <T>(path: string): T =>
  JSON.parse(readFileSync(new URL(`../../prisma/seed/${path}`, import.meta.url), 'utf8')) as T;

/**
 * Chaque gouvernorat est couvert par exactement une agence (décision n° 40), la même que le dépôt de
 * la liste officielle des zones (décision n° 42) ; sinon, erreur.
 */
export function checkCoverage(zones: DeliveryZones, { branches }: Branches): void {
  const owners = new Map<string, string[]>();
  for (const branch of branches) {
    for (const code of branch.governorates) {
      owners.set(code, [...(owners.get(code) ?? []), branch.code]);
    }
  }
  const known = new Set(zones.governorates.map((g) => toCode(g.name)));
  const problems: string[] = [];
  for (const g of zones.governorates) {
    const code = toCode(g.name);
    const owner = owners.get(code);
    if (owner?.length !== 1) {
      problems.push(`${g.name} (${code}) : ${owner?.join(', ') ?? 'aucune agence'}`);
    } else if (owner[0] !== g.depot) {
      problems.push(`${g.name} (${code}) : dépôt ${g.depot} mais agence ${owner[0]}`);
    }
  }
  for (const code of owners.keys()) if (!known.has(code)) problems.push(`code inconnu ${code}`);
  for (const branch of branches) {
    if (!READABLE_CODE.test(branch.code)) {
      problems.push(
        `code d'agence ${branch.code} : nom complet en MAJUSCULES et tiret bas attendu`,
      );
    }
  }
  if (problems.length > 0) {
    throw new Error(`Rattachement des gouvernorats invalide : ${problems.join(' ; ')}`);
  }
}

/**
 * Données de référence (DAT §6 « prisma/seed »), dans tous les environnements : 24 gouvernorats et
 * leurs zones de livraison avec délai (liste officielle Droppex, décision n° 42), les 8 agences et le
 * rattachement des zones (décision n° 40), les rôles livrés et leurs droits (création seule : un rôle
 * modifié par l'administration des accès n'est jamais remplacé, décision n° 50). Idempotent.
 * Ne supprime jamais rien : une zone retirée de la liste est archivée. Le délai suit la liste
 * officielle ; une adresse d'agence ou un rattachement saisis par l'administrateur ne sont jamais remplacés.
 */
export async function seedReference(
  prisma: PrismaClient,
  { zonesFile = 'geo/delivery-zones.json', now = new Date() } = {},
): Promise<string[]> {
  const report: string[] = [];
  const zones = readJson<DeliveryZones>(zonesFile);
  const { branches } = readJson<Branches>('geo/branches.json');
  checkCoverage(zones, { branches });

  let created = 0;
  let total = 0;
  let archived = 0;
  for (const governorate of zones.governorates) {
    const code = toCode(governorate.name);
    const row = await prisma.governorate.upsert({
      where: { insCode: governorate.insCode },
      create: { code, insCode: governorate.insCode, name: governorate.name },
      update: { code, name: governorate.name },
    });
    for (const zone of governorate.zones) {
      const delay = parseDelay(zone.delay);
      const data = {
        deliveryDelayKind: delay.kind,
        deliveryMinHours: delay.minHours,
        deliveryMaxHours: delay.maxHours,
        deliveriesPerWeek: delay.perWeek,
        deliveryDelayLabel: delay.label,
        archivedAt: null,
      };
      const where = { governorateId_name: { governorateId: row.id, name: zone.name } };
      if (await prisma.delegation.findUnique({ where, select: { id: true } })) {
        await prisma.delegation.update({ where, data });
      } else {
        await prisma.delegation.create({
          data: { governorateId: row.id, name: zone.name, ...data },
        });
        created++;
      }
      total++;
    }
    // Zone absente de la liste officielle : archivée, jamais supprimée (DAT §7)
    const { count } = await prisma.delegation.updateMany({
      where: {
        governorateId: row.id,
        name: { notIn: governorate.zones.map((z) => z.name) },
        archivedAt: null,
      },
      data: { archivedAt: now },
    });
    archived += count;
  }
  report.push(
    `${zones.governorates.length} gouvernorats, ${total} zones (${created} créées, ${archived} archivées)`,
  );

  let attached = 0;
  for (const branch of branches) {
    const saved = await prisma.branch.upsert({
      where: { code: branch.code },
      create: { code: branch.code, name: branch.name, kind: branch.kind },
      update: { name: branch.name, kind: branch.kind },
    });
    // Rattachement par défaut par gouvernorat, seulement pour une zone encore sans agence
    const { count } = await prisma.delegation.updateMany({
      where: {
        governorate: { code: { in: branch.governorates } },
        branchId: null,
        archivedAt: null,
      },
      data: { branchId: saved.id },
    });
    attached += count;
  }
  report.push(`${branches.length} agences, ${attached} zones rattachées`);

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
    const scopes =
      role.defaultScope === 'GLOBAL'
        ? [{ scopeType: 'GLOBAL' as const }]
        : role.defaultScope === 'SELF'
          ? // Livreur : ses propres données, et rattaché à son agence
            [{ scopeType: 'SELF' as const }, branchScope]
          : // BRANCH ; PORTEFEUILLE (accounts) et NAVETTES (Linehaul) en attendant leurs modules
            [branchScope];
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
