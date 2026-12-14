import type { Role } from '@droppex/api-client';

/**
 * Périmètre imposé par un rôle (décision n° 59) : Global, plusieurs agences ou une seule agence. Le
 * serveur reste seul juge (`422 SCOPE_NOT_ALLOWED_BY_ROLES`) ; ces fonctions guident seulement la saisie.
 */
export type RoleScopeKind = NonNullable<Role['scopeKind']>;

export const ROLE_SCOPE_KINDS: readonly RoleScopeKind[] = [
  'GLOBAL',
  'MULTI_BRANCH',
  'SINGLE_BRANCH',
];

const WIDTH: Record<RoleScopeKind, number> = { GLOBAL: 3, MULTI_BRANCH: 2, SINGLE_BRANCH: 1 };

/** Périmètre exigé d'un compte : le plus large de ses rôles ; null sans rôle typé */
export function requiredScopeKind(roles: readonly Pick<Role, 'scopeKind'>[]): RoleScopeKind | null {
  let widest: RoleScopeKind | null = null;
  for (const { scopeKind } of roles) {
    if (scopeKind && (!widest || WIDTH[scopeKind] > WIDTH[widest])) widest = scopeKind;
  }
  return widest;
}

/** Les rôles choisis n'imposent-ils pas tous le même périmètre ? */
export function mixedScopeKinds(roles: readonly Pick<Role, 'scopeKind'>[]): boolean {
  return new Set(roles.map((r) => r.scopeKind).filter(Boolean)).size > 1;
}

/** Périmètre saisi : global, ou une liste d'agences */
export interface ScopeValue {
  mode: 'GLOBAL' | 'BRANCH';
  branchIds: string[];
}

/**
 * Périmètre ajusté au type exigé, en gardant ce qui peut l'être : Global ; les agences déjà choisies ;
 * la première seulement pour une seule agence.
 */
export function fitScopeToKind(value: ScopeValue, kind: RoleScopeKind | null): ScopeValue {
  if (kind === 'GLOBAL') return { mode: 'GLOBAL', branchIds: [] };
  const branchIds = value.mode === 'BRANCH' ? value.branchIds : [];
  return {
    mode: 'BRANCH',
    branchIds: kind === 'SINGLE_BRANCH' ? branchIds.slice(0, 1) : branchIds,
  };
}

/** Le périmètre respecte-t-il le type exigé (comme le serveur) ? */
export function scopeMatchesKind(value: ScopeValue, kind: RoleScopeKind): boolean {
  switch (kind) {
    case 'GLOBAL':
      return value.mode === 'GLOBAL';
    case 'MULTI_BRANCH':
      return value.mode === 'BRANCH' && value.branchIds.length >= 1;
    case 'SINGLE_BRANCH':
      return value.mode === 'BRANCH' && value.branchIds.length === 1;
  }
}
