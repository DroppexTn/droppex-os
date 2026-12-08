import { readFileSync } from 'node:fs';
import type { PrismaClient } from '../generated/prisma/client.js';
import { FEATURE_KEYS } from '../modules/identity/public/permissions.js';
import { SYSTEM_ROLES } from '../modules/identity/public/system-roles.js';

export interface Divisions {
  governorates: { code: string; name: string; delegations: string[] }[];
}
export interface Branches {
  branches: { code: string; name: string; kind: 'HUB' | 'AGENCY'; governorates: string[] }[];
}

const readJson = <T>(path: string): T =>
  JSON.parse(readFileSync(new URL(`../../prisma/seed/${path}`, import.meta.url), 'utf8')) as T;

/** Chaque gouvernorat est couvert par exactement une agence (décision n° 40) ; sinon, erreur. */
export function checkCoverage(divisions: Divisions, { branches }: Branches): void {
  const owners = new Map<string, string[]>();
  for (const branch of branches) {
    for (const code of branch.governorates) {
      owners.set(code, [...(owners.get(code) ?? []), branch.code]);
    }
  }
  const known = new Set(divisions.governorates.map((g) => g.code));
  const problems = [
    ...divisions.governorates
      .filter((g) => owners.get(g.code)?.length !== 1)
      .map((g) => `${g.name} (${g.code}) : ${owners.get(g.code)?.join(', ') ?? 'aucune agence'}`),
    ...[...owners.keys()].filter((code) => !known.has(code)).map((code) => `code inconnu ${code}`),
  ];
  if (problems.length > 0) {
    throw new Error(`Rattachement des gouvernorats invalide : ${problems.join(' ; ')}`);
  }
}

/**
 * Données de référence (DAT §6 « prisma/seed »), dans tous les environnements : 24 gouvernorats et
 * délégations, rôles livrés et leurs droits, les 8 agences Droppex et le rattachement des délégations
 * (décision n° 40). Idempotent : peut être relancé. Ne supprime jamais rien et ne remplace jamais une
 * adresse, un archivage ou un rattachement saisis par l'administrateur.
 */
export async function seedReference(prisma: PrismaClient): Promise<string[]> {
  const report: string[] = [];
  const divisions = readJson<Divisions>('geo/tunisia-divisions.json');
  const { branches } = readJson<Branches>('geo/branches.json');
  checkCoverage(divisions, { branches });

  let delegationCount = 0;
  for (const governorate of divisions.governorates) {
    const row = await prisma.governorate.upsert({
      where: { code: governorate.code },
      create: { code: governorate.code, name: governorate.name },
      update: { name: governorate.name },
    });
    for (const name of governorate.delegations) {
      await prisma.delegation.upsert({
        where: { governorateId_name: { governorateId: row.id, name } },
        create: { governorateId: row.id, name },
        update: {},
      });
      delegationCount++;
    }
  }
  report.push(`${divisions.governorates.length} gouvernorats, ${delegationCount} délégations`);

  let attached = 0;
  for (const branch of branches) {
    const saved = await prisma.branch.upsert({
      where: { code: branch.code },
      create: { code: branch.code, name: branch.name, kind: branch.kind },
      update: { name: branch.name, kind: branch.kind },
    });
    // Rattachement par défaut par gouvernorat, seulement pour une délégation encore sans agence
    const { count } = await prisma.delegation.updateMany({
      where: { governorate: { code: { in: branch.governorates } }, branchId: null },
      data: { branchId: saved.id },
    });
    attached += count;
  }
  report.push(`${branches.length} agences, ${attached} délégations rattachées`);

  for (const role of SYSTEM_ROLES) {
    const saved = await prisma.role.upsert({
      where: { code: role.code },
      create: {
        code: role.code,
        name: role.name,
        audience: role.audience,
        isSystem: true,
        mfaRequired: role.mfaRequired,
      },
      update: {
        name: role.name,
        audience: role.audience,
        isSystem: true,
        mfaRequired: role.mfaRequired,
      },
    });
    for (const [featureKey, level] of Object.entries(role.permissions)) {
      await prisma.rolePermission.upsert({
        where: { roleId_featureKey: { roleId: saved.id, featureKey } },
        create: { roleId: saved.id, featureKey, level },
        update: { level },
      });
    }
  }
  report.push(`${SYSTEM_ROLES.length} rôles livrés, ${FEATURE_KEYS.length} fonctions au catalogue`);
  return report;
}
