import type { PermissionLevel, PermissionMap } from '@droppex/api-client';
import { levelOf } from '@/shared/permissions/permissions';

/** Rôle dont les droits ne sont jamais modifiables (`ROLE_LOCKED`, décision n° 50) */
export const SUPER_ADMIN_CODE = 'SUPER_ADMIN';

/**
 * Fonctions dont le niveau a changé. Le serveur fusionne les droits envoyés avec ceux du rôle
 * (`PATCH /admin/roles/{id}`) : seul l'écart est envoyé.
 */
export function permissionDiff(
  initial: PermissionMap,
  draft: PermissionMap,
): Record<string, PermissionLevel> {
  const diff: Record<string, PermissionLevel> = {};
  for (const [feature, level] of Object.entries(draft)) {
    if (levelOf(initial, feature) !== level) diff[feature] = level;
  }
  return diff;
}

/** Nombre de droits accordés (niveau autre que Masqué) */
export function grantedCount(permissions: PermissionMap): number {
  return Object.values(permissions).filter((level) => level !== 'HIDDEN').length;
}
