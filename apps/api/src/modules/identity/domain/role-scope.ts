import type { UserScopeRow } from './effective-rights.js';

/**
 * Type de périmètre porté par un rôle (décision n° 59, écart au DAT §7 et §10) : Global, plusieurs
 * agences ou une seule agence. `null` pour les rôles marchands et Office (périmètre compte, plus tard).
 */
export type RoleScopeKind = 'GLOBAL' | 'MULTI_BRANCH' | 'SINGLE_BRANCH';

export const ROLE_SCOPE_KINDS = [
  'GLOBAL',
  'MULTI_BRANCH',
  'SINGLE_BRANCH',
] as const satisfies readonly RoleScopeKind[];

/** Du plus large au plus restreint */
const WIDTH: Record<RoleScopeKind, number> = { GLOBAL: 3, MULTI_BRANCH: 2, SINGLE_BRANCH: 1 };

/**
 * Périmètre exigé d'un compte : le **plus large** de ses rôles (décision n° 59). `null` quand aucun
 * rôle ne porte de type (pas de règle à appliquer).
 */
export function requiredScopeKind(
  roles: readonly { scopeKind: RoleScopeKind | null }[],
): RoleScopeKind | null {
  let widest: RoleScopeKind | null = null;
  for (const { scopeKind } of roles) {
    if (scopeKind && (!widest || WIDTH[scopeKind] > WIDTH[widest])) widest = scopeKind;
  }
  return widest;
}

/**
 * Le périmètre respecte-t-il le type exigé ? Global : exactement `[GLOBAL]` ; plusieurs agences : une
 * ou plusieurs agences, jamais Global ; une seule agence : exactement une agence.
 */
export function scopeMatchesKind(kind: RoleScopeKind, scopes: readonly UserScopeRow[]): boolean {
  const branches = scopes.filter((s) => s.scopeType === 'BRANCH' && s.scopeId !== null);
  const onlyBranches = branches.length === scopes.length;
  switch (kind) {
    case 'GLOBAL':
      return scopes.length === 1 && scopes[0]!.scopeType === 'GLOBAL';
    case 'MULTI_BRANCH':
      return onlyBranches && branches.length >= 1;
    case 'SINGLE_BRANCH':
      return onlyBranches && branches.length === 1;
  }
}
