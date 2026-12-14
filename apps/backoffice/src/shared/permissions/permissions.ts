import type { PermissionLevel, PermissionMap } from '@droppex/api-client';

/** Fonctions de droits utilisées par les écrans (catalogue : apps/api …/identity/public/permissions.ts) */
export const FEATURES = {
  access: 'access',
  geoReferential: 'geo.referential',
  circuits: 'ops.circuits',
  accounts: 'accounts',
} as const;

const RANK: Record<PermissionLevel, number> = { HIDDEN: 0, READ: 1, WRITE: 2, APPROVE: 3 };

/** Niveau d'une fonction ; une fonction absente vaut Masqué (DAT §10) */
export function levelOf(permissions: PermissionMap, feature: string): PermissionLevel {
  return permissions[feature] ?? 'HIDDEN';
}

/** Vrai si le niveau détenu atteint le niveau demandé (Masqué < Lecture < Édition < Validation) */
export function hasLevel(
  permissions: PermissionMap,
  feature: string,
  level: PermissionLevel,
): boolean {
  return RANK[levelOf(permissions, feature)] >= RANK[level];
}

export function compareLevels(a: PermissionLevel, b: PermissionLevel): number {
  return RANK[a] - RANK[b];
}

/**
 * Clé de traduction du libellé d'une fonction (`access:features.<clé>`) : les points du code
 * (`ops.dock.rectify`) deviennent des `_`, car i18next lit le point comme un niveau d'imbrication.
 */
export function featureLabelKey(feature: string): string {
  return `access:features.${feature.replace(/\./g, '_')}`;
}
