import { Inject, Injectable } from '@nestjs/common';
import { AuditService } from '../../../core/audit/audit.service.js';
import { Transactional } from '../../../core/database/transactions.js';
import { DomainError, Errors } from '../../../core/errors/domain-error.js';
import type { BranchDto, CreateBranchBody, UpdateBranchBody } from '../api/geo.schemas.js';
import { isUniqueViolation } from '../../../core/database/prisma-errors.js';
import { GeoRepository, toBranchDto } from '../infrastructure/geo.repository.js';
import { GeoCache } from './geo-cache.js';

/**
 * Hub et agences (DAT §7) : saisie réservée à l'administrateur, `geo.referential` APPROVE
 * (DAT §8 ; décision n° 38). Chaque écriture : une transaction, avec son audit.
 */
@Injectable()
export class BranchCommands {
  constructor(
    @Inject(GeoRepository) private readonly repository: GeoRepository,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(GeoCache) private readonly cache: GeoCache,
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
}
