import { Global, Inject, Injectable, Module } from '@nestjs/common';
import {
  BRANCH_CLIENT_ACCOUNT_USAGE,
  type BranchClientAccountUsage,
} from '../../core/scope/branch-usage.js';
import {
  CLIENT_ACCOUNT_SUMMARY,
  type ClientAccountSummary,
  type ClientAccountSummaryReader,
} from '../../core/scope/client-account-summary.js';
import { AccountsRepository } from './infrastructure/accounts.repository.js';
import { SubAccountsRepository } from './infrastructure/sub-accounts.repository.js';

/** Port `BRANCH_CLIENT_ACCOUNT_USAGE` : comptes clients non supprimés d'une agence (décision n° 68). */
@Injectable()
export class BranchClientAccountUsageService implements BranchClientAccountUsage {
  constructor(@Inject(AccountsRepository) private readonly repository: AccountsRepository) {}

  countClientAccountsInBranch(branchId: string): Promise<number> {
    return this.repository.countInBranch(branchId);
  }
}

/** Port `CLIENT_ACCOUNT_SUMMARY` : raison sociale et offre du compte d'un marchand, pour `GET /me`. */
@Injectable()
export class ClientAccountSummaryService implements ClientAccountSummaryReader {
  constructor(
    @Inject(AccountsRepository) private readonly repository: AccountsRepository,
    @Inject(SubAccountsRepository) private readonly subAccounts: SubAccountsRepository,
  ) {}

  async activeSubAccountIds(accountId: string): Promise<string[]> {
    return (await this.subAccounts.listByAccount(accountId)).map((row) => row.id);
  }

  async findClientAccountSummary(accountId: string): Promise<ClientAccountSummary | null> {
    const row = await this.repository.find(accountId);
    return row ? { id: row.id, businessName: row.businessName, offer: row.offer } : null;
  }
}

/**
 * Ports du socle fournis par `accounts` aux modules qui ne l'importent pas (pas de dépendance en
 * boucle, DAT §5) : `BRANCH_CLIENT_ACCOUNT_USAGE` pour `geo`, garde de la suppression d'une agence
 * (décision n° 68) ; `CLIENT_ACCOUNT_SUMMARY` pour `identity`, compte du marchand dans `GET /me`.
 */
@Global()
@Module({
  providers: [
    AccountsRepository,
    SubAccountsRepository,
    BranchClientAccountUsageService,
    { provide: BRANCH_CLIENT_ACCOUNT_USAGE, useExisting: BranchClientAccountUsageService },
    ClientAccountSummaryService,
    { provide: CLIENT_ACCOUNT_SUMMARY, useExisting: ClientAccountSummaryService },
  ],
  exports: [BRANCH_CLIENT_ACCOUNT_USAGE, CLIENT_ACCOUNT_SUMMARY],
})
export class AccountsPortsModule {}
