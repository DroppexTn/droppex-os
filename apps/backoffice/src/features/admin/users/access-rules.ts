import type { Audience, Me, PermissionMap, Role, ScopeType, UserScope } from '@droppex/api-client';
import { compareLevels, levelOf } from '@/shared/permissions/permissions';
import {
  mixedScopeKinds,
  requiredScopeKind,
  type RoleScopeKind,
  type ScopeValue,
} from '@/shared/scope-kind';

/**
 * Garde-fou n° 1 de la décision n° 50 : personne ne donne plus que ses propres droits. Sert
 * seulement à verrouiller l'interface ; le serveur refuse avec `GRANT_EXCEEDS_OWN_RIGHTS`.
 */
export function exceedsOwnRights(granted: PermissionMap, mine: PermissionMap): boolean {
  return Object.entries(granted).some(
    ([feature, level]) => compareLevels(level, levelOf(mine, feature)) > 0,
  );
}

/** Rôles proposés pour un type de compte (`ROLE_AUDIENCE_MISMATCH` sinon) */
export function rolesForAudience(roles: Role[] | undefined, audience: Audience): Role[] {
  return (roles ?? []).filter((role) => role.audience === audience);
}

export type { ScopeValue } from '@/shared/scope-kind';

/** Mode de périmètre du formulaire ; seuls GLOBAL et BRANCH sont attribuables aujourd'hui */
export type ScopeMode = ScopeValue['mode'];

export function scopeValueOf(scopes: UserScope[]): ScopeValue {
  if (scopes.some((s) => s.scopeType === 'GLOBAL')) return { mode: 'GLOBAL', branchIds: [] };
  const branchIds = scopes
    .filter((s) => s.scopeType === 'BRANCH' && s.scopeId)
    .map((s) => s.scopeId as string);
  return { mode: 'BRANCH', branchIds };
}

/** Périmètre envoyé à l'API (`scopes[]`) */
export function toScopes(value: ScopeValue): { scopeType: ScopeType; scopeId?: string }[] {
  if (value.mode === 'BRANCH') {
    return value.branchIds.map((scopeId) => ({ scopeType: 'BRANCH', scopeId }));
  }
  return [{ scopeType: value.mode }];
}

/** Garde-fou n° 1 (périmètre) : global seulement pour un administrateur global (`SCOPE_EXCEEDS_OWN_SCOPE`) */
export function canGrantGlobal(me: Me): boolean {
  return me.scope.global;
}

/** Vrai si l'utilisateur administre son propre compte (garde-fou n° 2 : interdit par `/admin`) */
export function isSelf(me: Me, userId: string): boolean {
  return me.id === userId;
}

/** Règle de périmètre des rôles choisis (décision n° 59) : type exigé, rôles qui l'imposent, mélange */
export function scopeRuleOf(
  roles: readonly Role[],
  roleIds: readonly string[],
): { kind: RoleScopeKind | null; imposedBy: string[]; mixed: boolean } {
  const chosen = roles.filter((role) => roleIds.includes(role.id));
  const kind = requiredScopeKind(chosen);
  return {
    kind,
    imposedBy: chosen.filter((role) => role.scopeKind === kind).map((role) => role.name),
    mixed: mixedScopeKinds(chosen),
  };
}
