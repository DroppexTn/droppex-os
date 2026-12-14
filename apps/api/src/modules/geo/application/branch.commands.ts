import { Inject, Injectable } from '@nestjs/common';
import { AuditService } from '../../../core/audit/audit.service.js';
import { CLOCK, type Clock } from '../../../core/clock/clock.js';
import { Transactional } from '../../../core/database/transactions.js';
import { DomainError, Errors, type FieldProblem } from '../../../core/errors/domain-error.js';
import {
  BRANCH_ACCOUNT_USAGE,
  BRANCH_CLIENT_ACCOUNT_USAGE,
  type BranchAccountUsage,
  type BranchClientAccountUsage,
} from '../../../core/scope/branch-usage.js';
import type { BranchDto, CreateBranchBody, UpdateBranchBody } from '../api/geo.schemas.js';
import { isUniqueViolation } from '../../../core/database/prisma-errors.js';
import { GeoRepository, toBranchDto } from '../infrastructure/geo.repository.js';
import { GeoCache } from './geo-cache.js';

/**
 * Hub et agences (DAT §7) : saisie réservée à l'administrateur, `geo.referential` APPROVE
 * (DAT §8 ; décision n° 38). Chaque écriture : une transaction, avec son audit. Suppression douce,
 * refusée tant que l'agence sert encore (décision n° 68).
 */
@Injectable()
export class BranchCommands {
  constructor(
    @Inject(GeoRepository) private readonly repository: GeoRepository,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(GeoCache) private readonly cache: GeoCache,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(BRANCH_ACCOUNT_USAGE) private readonly accounts: BranchAccountUsage,
    @Inject(BRANCH_CLIENT_ACCOUNT_USAGE) private readonly clientAccounts: BranchClientAccountUsage,
  ) {}

  async create(body: CreateBranchBody, actorId: string): Promise<BranchDto> {
    const branch = await this.createInTransaction(body, actorId);
    await this.cache.invalidate();
    return branch;
  }

  async update(id: string, body: UpdateBranchBody): Promise<BranchDto> {
    const branch = await this.updateInTransaction(id, body);
    await this.cache.invalidate();
    return branch;
  }

  async delete(id: string, version: number): Promise<void> {
    await this.deleteInTransaction(id, version);
    await this.cache.invalidate();
  }

  @Transactional()
  private async createInTransaction(body: CreateBranchBody, actorId: string): Promise<BranchDto> {
    try {
      const branch = toBranchDto(
        await this.repository.createBranch({ ...body, createdBy: actorId }),
      );
      await this.audit.record({
        action: 'geo.branch.created',
        targetType: 'branch',
        targetId: branch.id,
        after: branch,
      });
      return branch;
    } catch (error) {
      if (isUniqueViolation(error))
        throw new DomainError('BRANCH_CODE_TAKEN', 409, 'Code d’agence déjà utilisé');
      throw error;
    }
  }

  @Transactional()
  private async updateInTransaction(
    id: string,
    { version, ...changes }: UpdateBranchBody,
  ): Promise<BranchDto> {
    const current = await this.repository.findBranch(id);
    if (!current) throw Errors.notFound();
    const branch = toBranchDto(await this.repository.updateBranch(id, version, changes));
    await this.audit.record({
      action: 'geo.branch.updated',
      targetType: 'branch',
      targetId: id,
      before: toBranchDto(current),
      after: branch,
    });
    return branch;
  }

  /**
   * Décision n° 68 : verrou de la ligne, puis refus si un circuit actif ou un compte non supprimé
   * dépend encore de l'agence (`422 BRANCH_IN_USE`, raisons dans `errors[]`) ; sinon suppression
   * douce, code libéré, audit avec l'état d'avant (dont le code).
   */
  @Transactional()
  private async deleteInTransaction(id: string, version: number): Promise<void> {
    const current = await this.repository.findBranch(id);
    if (!current) throw Errors.notFound();
    await this.repository.lockBranch(id);
    const [circuits, accounts, clientAccounts] = await Promise.all([
      this.repository.countActiveCircuits(id),
      this.accounts.countAccountsInBranch(id),
      this.clientAccounts.countClientAccountsInBranch(id),
    ]);
    const reasons: FieldProblem[] = [];
    if (circuits > 0)
      reasons.push({
        path: 'circuits',
        code: 'BRANCH_HAS_ACTIVE_CIRCUITS',
        message: 'Circuits encore actifs',
      });
    if (accounts > 0)
      reasons.push({
        path: 'accounts',
        code: 'BRANCH_HAS_ACCOUNTS',
        message: 'Comptes encore rattachés',
      });
    if (clientAccounts > 0)
      reasons.push({
        path: 'clientAccounts',
        code: 'BRANCH_HAS_CLIENT_ACCOUNTS',
        message: 'Comptes clients encore rattachés',
      });
    if (reasons.length > 0)
      throw new DomainError('BRANCH_IN_USE', 422, 'Agence encore utilisée', reasons);
    await this.repository.softDeleteBranch(id, version, this.clock.now());
    await this.audit.record({
      action: 'geo.branch.deleted',
      targetType: 'branch',
      targetId: id,
      before: toBranchDto(current),
    });
  }
}
