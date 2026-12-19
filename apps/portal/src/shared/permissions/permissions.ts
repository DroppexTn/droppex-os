import type { PermissionLevel, PermissionMap } from '@droppex/api-client';

/**
 * Fonctions de droits utilisées par les écrans du portail (catalogue :
 * apps/api …/identity/public/permissions.ts). Même logique que le back-office.
 */
export const FEATURES = {
  /** DS-03 §4 et §5, DS-04 §3.1 ligne 3 : colis du compte (création et gestion, décision n° 114) */
  parcels: 'parcels',
  /** DS-04 §3.1 ligne 4 : impression des bordereaux (décision n° 120 ; imprimer demande Édition) */
  labels: 'labels',
  /** DS-04 §10 et §3.1 ligne 9 : boutiques (sous-comptes) d'un compte Pro Sender */
  shops: 'pro.shops',
  /** DS-04 §3 : équipe (collaborateurs) d'un compte Pro Sender, gérée par le gérant (décision n° 106) */
  team: 'pro.team',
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

/**
 * Clé de traduction du libellé d'une fonction (`access:features.<clé>`) : les points du code
 * (`pro.shops`) deviennent des `_`, car i18next lit le point comme un niveau d'imbrication.
 */
export function featureLabelKey(feature: string): string {
  return `access:features.${feature.replace(/\./g, '_')}`;
}
