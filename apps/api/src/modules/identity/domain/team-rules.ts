import type { UserScopeRow } from './effective-rights.js';

/**
 * Équipe d'un compte Pro Sender (DS-04 §3 « Gouvernance d'équipe », décision n° 106). Fonctions pures,
 * sans NestJS ni Prisma.
 */

/** Rôles de propriétaire d'un compte client : un seul par compte, jamais attribués par l'équipe */
export const OWNER_ROLE_CODES = ['MARCHAND_LITE', 'PRO_GERANT'] as const;

/**
 * Profils des collaborateurs (DS-04 §3.1, colonnes 2 à 5) : le gérant choisit l'un d'eux, jamais le
 * profil de gérant (un seul propriétaire par compte) ni celui de Marchand Lite.
 */
export const TEAM_PROFILES = [
  'PRO_CONFIRMATEUR',
  'PRO_MAGASINIER',
  'PRO_AGENT_SAV',
  'PRO_COMPTABLE',
] as const;
export type TeamProfile = (typeof TEAM_PROFILES)[number];

/**
 * Profils affectables à des boutiques (DS-04 §3.1 ligne 9) : Confirmateur et Agent SAV « selon
 * affectation » ; Magasinier « selon entrepôt », affecté par boutique en attendant les entrepôts
 * (DS-04 §10.2 ; choix du maître d'ouvrage, décision n° 106). Le Comptable voit « toutes boutiques ».
 */
export const ASSIGNABLE_PROFILES: readonly TeamProfile[] = [
  'PRO_CONFIRMATEUR',
  'PRO_MAGASINIER',
  'PRO_AGENT_SAV',
];

export function isTeamProfile(code: string | null): code is TeamProfile {
  return code !== null && (TEAM_PROFILES as readonly string[]).includes(code);
}

export function isAssignableProfile(code: string | null): boolean {
  return code !== null && (ASSIGNABLE_PROFILES as readonly string[]).includes(code);
}

export function isOwnerRole(code: string | null): boolean {
  return code !== null && (OWNER_ROLE_CODES as readonly string[]).includes(code);
}

/**
 * Périmètre d'un collaborateur (DAT §10) : toujours son compte, plus ses boutiques affectées
 * (dédoublonnées, triées : l'audit et les comparaisons restent stables).
 */
export function teamScopes(accountId: string, subAccountIds: readonly string[]): UserScopeRow[] {
  return [
    { scopeType: 'ACCOUNT', scopeId: accountId },
    ...[...new Set(subAccountIds)]
      .sort()
      .map((scopeId): UserScopeRow => ({ scopeType: 'SUB_ACCOUNT', scopeId })),
  ];
}

/** Boutiques affectées d'après les lignes de périmètre d'un utilisateur */
export function assignedSubAccountIds(scopes: readonly UserScopeRow[]): string[] {
  return [
    ...new Set(
      scopes.filter((s) => s.scopeType === 'SUB_ACCOUNT' && s.scopeId).map((s) => s.scopeId!),
    ),
  ].sort();
}
