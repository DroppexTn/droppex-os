import { Inject, Injectable } from '@nestjs/common';
import { AuditService } from '../../../core/audit/audit.service.js';
import { Transactional } from '../../../core/database/transactions.js';
import { Errors } from '../../../core/errors/domain-error.js';
import type { GovernorateDto, UpdateGovernorateBody } from '../api/geo.schemas.js';
import { GeoRepository } from '../infrastructure/geo.repository.js';
import { GeoCache } from './geo-cache.js';

/**
 * Renommage d'un gouvernorat (décision n° 64) : seul le nom change, le code (adresses des pages,
 * rattachement des agences) reste le même. La base fait foi : le seed ne remet plus le nom.
 */
@Injectable()
export class GovernorateCommands {
  constructor(
    @Inject(GeoRepository) private readonly repository: GeoRepository,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(GeoCache) private readonly cache: GeoCache,
  ) {}

  async rename(code: string, body: UpdateGovernorateBody): Promise<GovernorateDto> {
    const governorate = await this.renameInTransaction(code, body);
    await this.cache.invalidate();
    return governorate;
  }

  @Transactional()
  private async renameInTransaction(
    code: string,
    { version, name }: UpdateGovernorateBody,
  ): Promise<GovernorateDto> {
    const current = await this.repository.findGovernorate(code);
    if (!current) throw Errors.notFound();
    const governorate = await this.repository.updateGovernorate(current.id, version, { name });
    await this.audit.record({
      action: 'geo.governorate.updated',
      targetType: 'governorate',
      targetId: current.id,
      before: { name: current.name },
      after: { name: governorate.name },
    });
    return governorate;
  }
}
