import { Global, Inject, Injectable, Module } from '@nestjs/common';
import {
  BRANCH_CLIENT_ACCOUNT_USAGE,
  type BranchClientAccountUsage,
} from '../../core/scope/branch-usage.js';
import { AccountsRepository } from './infrastructure/accounts.repository.js';

/** Port `BRANCH_CLIENT_ACCOUNT_USAGE` : comptes clients non supprimés d'une agence (décision n° 68). */
@Injectable()
export class BranchClientAccountUsageService implements BranchClientAccountUsage {
  constructor(@Inject(AccountsRepository) private readonly repository: AccountsRepository) {}

  countClientAccountsInBranch(branchId: string): Promise<number> {
    return this.repository.countInBranch(branchId);
  }
}

/**
 * Ports du socle fournis par `accounts` à `geo`, qui ne l'importe pas (pas de dépendance en boucle,
 * DAT §5) : `BRANCH_CLIENT_ACCOUNT_USAGE`, garde de la suppression d'une agence (décision n° 68).
 */
@Global()
@Module({
  providers: [
    AccountsRepository,
    BranchClientAccountUsageService,
    { provide: BRANCH_CLIENT_ACCOUNT_USAGE, useExisting: BranchClientAccountUsageService },
  ],
  exports: [BRANCH_CLIENT_ACCOUNT_USAGE],
})
export class AccountsPortsModule {}
