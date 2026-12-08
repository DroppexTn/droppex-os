import {
  type PermissionLevel,
  type PermissionMap,
  strongest,
} from '../../../core/auth/permission-level.js';
import type { ScopeContext } from '../../../core/scope/scope.js';

/** Une ligne `role_permissions` d'un des rôles de l'utilisateur. */
export interface GrantedPermission {
  featureKey: string;
  level: PermissionLevel;
}

/**
 * Droits effectifs (DAT §10) : pour chaque fonction, le niveau le plus fort parmi tous les rôles.
 * Une fonction absente vaut HIDDEN ; les lignes HIDDEN ne sont pas gardées.
 */
export function mergePermissions(grants: readonly GrantedPermission[]): PermissionMap {
  const merged: Record<string, PermissionLevel> = {};
  for (const { featureKey, level } of grants) {
    merged[featureKey] = strongest(merged[featureKey], level);
  }
  for (const [key, level] of Object.entries(merged)) if (level === 'HIDDEN') delete merged[key];
  return merged;
}

export type ScopeType =
  'GLOBAL' | 'BRANCH' | 'ACCOUNT' | 'SUB_ACCOUNT' | 'WAREHOUSE' | 'OFFICE' | 'SELF';

export interface UserScopeRow {
  scopeType: ScopeType;
  scopeId: string | null;
}

/** Périmètres de l'utilisateur (DAT §10) ; sans aucune ligne, il ne voit aucune donnée. */
export function effectiveScope(rows: readonly UserScopeRow[]): ScopeContext {
  const ids = (type: ScopeType) =>
    [
      ...new Set(rows.filter((r) => r.scopeType === type && r.scopeId).map((r) => r.scopeId!)),
    ].sort();
  return {
    global: rows.some((r) => r.scopeType === 'GLOBAL'),
    branchIds: ids('BRANCH'),
    accountIds: ids('ACCOUNT'),
    subAccountIds: ids('SUB_ACCOUNT'),
    warehouseIds: ids('WAREHOUSE'),
    officeIds: ids('OFFICE'),
    self: rows.some((r) => r.scopeType === 'SELF'),
  };
}
