import { Inject, Injectable } from '@nestjs/common';
import { AuditService } from '../../../core/audit/audit.service.js';
import { isUniqueViolation } from '../../../core/database/prisma-errors.js';
import { Transactional } from '../../../core/database/transactions.js';
import { DomainError, Errors } from '../../../core/errors/domain-error.js';
import type { DelegationDto, UpdateDelegationBody } from '../api/geo.schemas.js';
import { GeoRepository, toDelegationDto } from '../infrastructure/geo.repository.js';
import { GeoCache } from './geo-cache.js';

/** Nom déjà porté par une autre délégation du gouvernorat : l'erreur va sous le champ Nom */
const nameTaken = () =>
  new DomainError('DELEGATION_NAME_TAKEN', 409, 'Nom déjà utilisé dans ce gouvernorat', [
    {
      path: 'name',
      code: 'DELEGATION_NAME_TAKEN',
      message: 'Nom déjà utilisé dans ce gouvernorat',
    },
  ]);

/**
 * Délégation : nom (décision n° 64 ; le nom d'origine `sourceName` ne change pas) et centre (AV-10).
 * Ni délai ni agence propres : le circuit principal, choisi depuis le circuit, porte les deux
 * (décision n° 65).
 */
@Injectable()
export class DelegationCommands {
  constructor(
    @Inject(GeoRepository) private readonly repository: GeoRepository,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(GeoCache) private readonly cache: GeoCache,
  ) {}

  async update(id: string, body: UpdateDelegationBody): Promise<DelegationDto> {
    const delegation = await this.updateInTransaction(id, body);
    await this.cache.invalidate();
    return delegation;
  }

  @Transactional()
  private async updateInTransaction(
    id: string,
    { version, ...changes }: UpdateDelegationBody,
  ): Promise<DelegationDto> {
    const current = await this.repository.findDelegation(id);
    if (!current) throw Errors.notFound();
    let row;
    try {
      row = await this.repository.updateDelegation(id, version, changes);
    } catch (error) {
      if (isUniqueViolation(error)) throw nameTaken();
      throw error;
    }
    const delegation = toDelegationDto(row);
    await this.audit.record({
      action: 'geo.delegation.updated',
      targetType: 'delegation',
      targetId: id,
      before: toDelegationDto(current),
      after: delegation,
    });
    return delegation;
  }
}
