import type { Principal } from '../../../core/auth/principal.js';
import { Errors } from '../../../core/errors/domain-error.js';
import { canSeeBranch } from '../../../core/scope/scope.js';
import type { AccountRow, AccountsRepository } from '../infrastructure/accounts.repository.js';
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

/** Compte non supprimé du périmètre et du portefeuille ; sinon 404 (DAT §10, décision n° 93) */
export async function findAccountInScope(
  repository: AccountsRepository,
  actor: Principal,
  id: string,
): Promise<AccountRow> {
  const row = await repository.find(id);
  if (!row || !canSeeAccount(actor, row)) throw Errors.notFound();
  return row;
}
