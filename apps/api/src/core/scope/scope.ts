import { Errors } from '../errors/domain-error.js';

/**
 * Périmètre de données d'un utilisateur (DAT §10) : GLOBAL, BRANCH (une ou plusieurs agences),
 * ACCOUNT, SUB_ACCOUNT ou WAREHOUSE, OFFICE, SELF.
 */
export interface ScopeContext {
  global: boolean;
  branchIds: readonly string[];
  accountIds: readonly string[];
  subAccountIds: readonly string[];
  warehouseIds: readonly string[];
  officeIds: readonly string[];
  /** SELF : seulement ses propres objets (le livreur, sa tournée…) */
  self: boolean;
}

export const EMPTY_SCOPE: ScopeContext = {
  global: false,
  branchIds: [],
  accountIds: [],
  subAccountIds: [],
  warehouseIds: [],
  officeIds: [],
  self: false,
};

/** L'utilisateur voit-il cette agence ? */
export function canSeeBranch(scope: ScopeContext, branchId: string): boolean {
  return scope.global || scope.branchIds.includes(branchId);
}

/** Vérifie l'accès à une agence ; hors périmètre = 404, comme si l'objet n'existait pas (DAT §10). */
export function assertBranchInScope(scope: ScopeContext, branchId: string): void {
  if (!canSeeBranch(scope, branchId)) throw Errors.notFound();
}

/**
 * Filtre Prisma sur une colonne d'agence, à ajouter à chaque lecture (DAT §10, point 2).
 * `undefined` = aucun filtre (périmètre global).
 */
export function branchFilter(scope: ScopeContext): { in: string[] } | undefined {
  return scope.global ? undefined : { in: [...scope.branchIds] };
}
