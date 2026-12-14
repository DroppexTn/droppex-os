import {
  type PermissionLevel,
  type PermissionMap,
  satisfies,
} from '../../../core/auth/permission-level.js';
import type { ScopeContext } from '../../../core/scope/scope.js';
import type { ScopeType, UserScopeRow } from './effective-rights.js';

/**
 * Garde-fous de l'administration des accès (décision n° 50, DAT §10). Fonctions pures : l'application
 * les appelle et choisit l'erreur.
 */

/** Publics gérés par `/admin` ; marchands et Offices passeront par `/team` (DAT §8). */
export const MANAGED_AUDIENCES = ['STAFF', 'DRIVER'] as const;
export type ManagedAudience = (typeof MANAGED_AUDIENCES)[number];

/** Périmètres attribuables aujourd'hui ; ACCOUNT, OFFICE… viendront avec leurs modules. */
export const MANAGED_SCOPE_TYPES = ['GLOBAL', 'BRANCH'] as const satisfies ScopeType[];
export type ManagedScopeType = (typeof MANAGED_SCOPE_TYPES)[number];

/**
 * Décision n° 58 : un livreur (DRIVER) est rattaché à **une seule agence** : ni global, ni plusieurs
 * agences, ni aucune.
 */
export function driverScopeValid(scopes: readonly UserScopeRow[]): boolean {
  return scopes.length === 1 && scopes[0]!.scopeType === 'BRANCH' && scopes[0]!.scopeId !== null;
}

/** Code du rôle livré dont il doit toujours rester un titulaire actif à périmètre global. */
export const SUPER_ADMIN_ROLE = 'SUPER_ADMIN';

/**
 * (1) « Sans jamais dépasser leurs propres droits » (DAT §10) : fonctions dont le niveau demandé est
 * au-dessus de celui de l'auteur. `HIDDEN` ne donne rien : toujours permis.
 */
export function grantsBeyond(
  actor: PermissionMap,
  requested: Readonly<Record<string, PermissionLevel>>,
): string[] {
  return Object.entries(requested)
    .filter(([feature, level]) => level !== 'HIDDEN' && !satisfies(actor[feature], level))
    .map(([feature]) => feature)
    .sort();
}

/**
 * (1) Périmètres attribués : un auteur sans GLOBAL ne donne ni GLOBAL ni une agence hors des siennes.
 */
export function scopesWithin(actor: ScopeContext, scopes: readonly UserScopeRow[]): boolean {
  if (actor.global) return true;
  return scopes.every(
    (s) => s.scopeType === 'BRANCH' && s.scopeId !== null && actor.branchIds.includes(s.scopeId),
  );
}

/**
 * (1) Comptes visibles et gérables : un auteur sans GLOBAL ne voit que les comptes rattachés à au
 * moins une de ses agences et à aucune autre (sinon il agirait au-delà de son périmètre).
 */
export function canManageUser(actor: ScopeContext, target: readonly UserScopeRow[]): boolean {
  if (actor.global) return true;
  const branches = target.filter((s) => s.scopeType === 'BRANCH');
  return branches.length > 0 && scopesWithin(actor, target);
}

/** (4) Désactiver la double authentification demande le niveau Validation (décision n° 50). */
export function canDisableMfa(actor: PermissionMap): boolean {
  return satisfies(actor.access, 'APPROVE');
}
