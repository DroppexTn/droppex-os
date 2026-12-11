import { Global, Module } from '@nestjs/common';
import { BRANCH_ACCOUNT_USAGE } from '../../core/scope/branch-usage.js';
import { BranchAccountUsageService } from './application/branch-account-usage.service.js';
import { AccessAdminRepository } from './infrastructure/access-admin.repository.js';

/**
 * Ports du socle fournis par `identity` aux modules de la couche basse, qui ne l'importent pas
 * (pas de dépendance en boucle, DAT §5) : `BRANCH_ACCOUNT_USAGE` pour `geo` (décision n° 68).
 */
@Global()
@Module({
  providers: [
    AccessAdminRepository,
    BranchAccountUsageService,
    { provide: BRANCH_ACCOUNT_USAGE, useExisting: BranchAccountUsageService },
  ],
  exports: [BRANCH_ACCOUNT_USAGE],
})
export class IdentityPortsModule {}
