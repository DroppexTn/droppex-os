import { Inject, Injectable } from '@nestjs/common';
import type { Principal } from '../../../core/auth/principal.js';
import { AccountErrors } from '../domain/account-errors.js';
import { AccountsRepository, type AccountRow } from '../infrastructure/accounts.repository.js';
import { findAccountInScope } from './account-access.js';

/**
 * Compte client sur lequel porte une action sur ses boutiques (DAT §10) : pour le personnel, celui
 * demandé dans l'adresse, s'il est dans le périmètre et le portefeuille (décision n° 93, sinon 404) ;
 * pour un marchand ou un membre de son équipe, celui de son périmètre `ACCOUNT` (`404
 * ACCOUNT_NOT_FOUND` s'il n'en a pas ou s'il est supprimé).
 */
@Injectable()
export class AccountResolver {
  constructor(@Inject(AccountsRepository) private readonly accounts: AccountsRepository) {}

  forStaff(actor: Principal, accountId: string): Promise<AccountRow> {
    return findAccountInScope(this.accounts, actor, accountId);
  }

  async forMerchant(actor: Principal): Promise<AccountRow> {
    const accountId = actor.scope.accountIds[0];
    const row = accountId ? await this.accounts.find(accountId) : null;
    if (!row) throw AccountErrors.accountNotFound();
    return row;
  }
}
