import { Inject, Injectable } from '@nestjs/common';
import type { BranchAccountUsage } from '../../../core/scope/branch-usage.js';
import { AccessAdminRepository } from '../infrastructure/access-admin.repository.js';

/** Port `BRANCH_ACCOUNT_USAGE` : comptes non supprimés rattachés à une agence (décision n° 68). */
@Injectable()
export class BranchAccountUsageService implements BranchAccountUsage {
  constructor(@Inject(AccessAdminRepository) private readonly repository: AccessAdminRepository) {}

  countAccountsInBranch(branchId: string): Promise<number> {
    return this.repository.countAccountsInBranch(branchId);
  }
}
