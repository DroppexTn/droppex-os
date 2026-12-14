import type { Principal } from '../../../core/auth/principal.js';
import { canSeeBranch } from '../../../core/scope/scope.js';
import { seesAllAccounts } from '../domain/account-rules.js';

/**
 * Portefeuille (décision n° 93) : avec `accounts` Validation, tous les comptes des agences du
 * périmètre ; en dessous, seulement ceux dont l'utilisateur est le commercial responsable.
 */
export function canSeeAccount(
  actor: Principal,
  account: { branchId: string; salesRepId: string | null },
): boolean {
  if (!canSeeBranch(actor.scope, account.branchId)) return false;
  return seesAllAccounts(actor.permissions.accounts) || account.salesRepId === actor.userId;
}

/** Commercial imposé par le portefeuille dans une liste ; `undefined` = tous (Validation) */
export function portfolioSalesRep(actor: Principal): string | undefined {
  return seesAllAccounts(actor.permissions.accounts) ? undefined : actor.userId;
}
