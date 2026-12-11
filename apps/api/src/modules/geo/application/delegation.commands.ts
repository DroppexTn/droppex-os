import { Inject, Injectable } from '@nestjs/common';
import { AuditService } from '../../../core/audit/audit.service.js';
import { isUniqueViolation } from '../../../core/database/prisma-errors.js';
import { Transactional } from '../../../core/database/transactions.js';
import { DomainError, Errors } from '../../../core/errors/domain-error.js';
import type { DelegationDto, UpdateDelegationBody } from '../api/geo.schemas.js';
import { delayFromInput } from '../domain/delivery-delay.js';
import { GeoRepository, toDelegationDto } from '../infrastructure/geo.repository.js';
import { GeoCache } from './geo-cache.js';

/** Nom déjà porté par une autre zone du gouvernorat : l'erreur va sous le champ Nom */
const nameTaken = () =>
  new DomainError('DELEGATION_NAME_TAKEN', 409, 'Nom déjà utilisé dans ce gouvernorat', [
    {
      path: 'name',
      code: 'DELEGATION_NAME_TAKEN',
      message: 'Nom déjà utilisé dans ce gouvernorat',
    },
  ]);

/**
 * Zone de livraison : nom et délai (décision n° 64 ; le nom d'origine `sourceName` ne change pas),
 * agence, circuit principal par défaut (DS-08 §5.1), centre (AV-10).
 * Aucune règle de cohérence entre l'agence et l'agence du circuit : question ouverte n° 32.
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
    { version, delivery, ...changes }: UpdateDelegationBody,
  ): Promise<DelegationDto> {
    const current = await this.repository.findDelegation(id);
    if (!current) throw Errors.notFound();
    if (changes.branchId) {
      const branch = await this.repository.findBranch(changes.branchId);
      if (!branch || branch.archivedAt)
        throw new DomainError('BRANCH_NOT_FOUND', 422, 'Agence inconnue ou archivée');
    }
    if (changes.defaultCircuitId) {
      const circuit = await this.repository.findCircuit(changes.defaultCircuitId);
      if (!circuit || circuit.archivedAt)
        throw new DomainError('CIRCUIT_NOT_FOUND', 422, 'Circuit inconnu ou archivé');
    }
    const delay = delivery && delayFromInput(delivery);
    let row;
    try {
      row = await this.repository.updateDelegation(id, version, {
        ...changes,
        ...(delay && {
          deliveryDelayKind: delay.kind,
          deliveryMinHours: delay.minHours,
          deliveryMaxHours: delay.maxHours,
          deliveriesPerWeek: delay.perWeek,
          deliveryDelayLabel: delay.label,
        }),
      });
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
