import { Inject, Injectable } from '@nestjs/common';
import { AuditService } from '../../../core/audit/audit.service.js';
import { CLOCK, type Clock } from '../../../core/clock/clock.js';
import { Transactional } from '../../../core/database/transactions.js';
import { DomainError, Errors } from '../../../core/errors/domain-error.js';
import { assertBranchInScope, branchFilter, type ScopeContext } from '../../../core/scope/scope.js';
import type {
  CircuitDto,
  CreateCircuitBody,
  SetOpenDaysBody,
  UpdateCircuitBody,
} from '../api/geo.schemas.js';
import { normalizeWeekdays } from '../domain/geo.js';
import { isUniqueViolation } from '../../../core/database/prisma-errors.js';
import { GeoRepository, toCircuitDto } from '../infrastructure/geo.repository.js';
import { GeoCache } from './geo-cache.js';

const codeTaken = () =>
  new DomainError('CIRCUIT_CODE_TAKEN', 409, 'Code de circuit déjà utilisé dans cette agence');

/**
 * Matrice des circuits d'une agence (DS-08 §5.1 ; ligne 2.4 de la matrice Ops, DS-08 §1 ;
 * décision n° 38) : lecture, création et modification dans le périmètre de l'agence (404 hors périmètre,
 * DAT §10). Les droits (READ, WRITE, APPROVE) sont vérifiés par la route.
 */
@Injectable()
export class CircuitCommands {
  constructor(
    @Inject(GeoRepository) private readonly repository: GeoRepository,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(GeoCache) private readonly cache: GeoCache,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async list(
    scope: ScopeContext,
    branchId: string | undefined,
    includeArchived: boolean,
  ): Promise<CircuitDto[]> {
    if (branchId) assertBranchInScope(scope, branchId);
    const rows = await this.repository.listCircuits({
      branchId: branchId ?? branchFilter(scope),
      ...(includeArchived ? {} : { archivedAt: null }),
    });
    return rows.map(toCircuitDto);
  }

  async get(scope: ScopeContext, id: string): Promise<CircuitDto> {
    const row = await this.repository.findCircuit(id);
    if (!row) throw Errors.notFound();
    assertBranchInScope(scope, row.branchId);
    return toCircuitDto(row);
  }

  async create(scope: ScopeContext, body: CreateCircuitBody, actorId: string): Promise<CircuitDto> {
    const circuit = await this.createInTransaction(scope, body, actorId);
    await this.cache.invalidate();
    return circuit;
  }

  async update(scope: ScopeContext, id: string, body: UpdateCircuitBody): Promise<CircuitDto> {
    const circuit = await this.updateInTransaction(scope, id, body);
    await this.cache.invalidate();
    return circuit;
  }

  async setOpenDays(scope: ScopeContext, id: string, body: SetOpenDaysBody): Promise<CircuitDto> {
    const circuit = await this.setOpenDaysInTransaction(scope, id, body);
    await this.cache.invalidate();
    return circuit;
  }

  /** Archivage (jamais de suppression) : « Complet » de la ligne 2.4, donc APPROVE sur la route. */
  async archive(scope: ScopeContext, id: string, version: number): Promise<CircuitDto> {
    const circuit = await this.archiveInTransaction(scope, id, version);
    await this.cache.invalidate();
    return circuit;
  }

  @Transactional()
  private async createInTransaction(
    scope: ScopeContext,
    body: CreateCircuitBody,
    actorId: string,
  ): Promise<CircuitDto> {
    assertBranchInScope(scope, body.branchId);
    const branch = await this.repository.findBranch(body.branchId);
    if (!branch) throw Errors.notFound();
    if (branch.archivedAt) throw new DomainError('BRANCH_ARCHIVED', 422, 'Agence archivée');
    const { openDays, ...data } = body;
    try {
      const circuit = toCircuitDto(
        await this.repository.createCircuit(
          { ...data, createdBy: actorId },
          normalizeWeekdays(openDays),
        ),
      );
      await this.audit.record({
        action: 'geo.circuit.created',
        targetType: 'circuit',
        targetId: circuit.id,
        after: circuit,
      });
      return circuit;
    } catch (error) {
      if (isUniqueViolation(error)) throw codeTaken();
      throw error;
    }
  }

  @Transactional()
  private async updateInTransaction(
    scope: ScopeContext,
    id: string,
    { version, ...changes }: UpdateCircuitBody,
  ): Promise<CircuitDto> {
    const before = await this.get(scope, id);
    try {
      const circuit = toCircuitDto(await this.repository.updateCircuit(id, version, changes));
      await this.audit.record({
        action: 'geo.circuit.updated',
        targetType: 'circuit',
        targetId: id,
        before,
        after: circuit,
      });
      return circuit;
    } catch (error) {
      if (isUniqueViolation(error)) throw codeTaken();
      throw error;
    }
  }

  @Transactional()
  private async setOpenDaysInTransaction(
    scope: ScopeContext,
    id: string,
    body: SetOpenDaysBody,
  ): Promise<CircuitDto> {
    const before = await this.get(scope, id);
    const circuit = toCircuitDto(
      await this.repository.replaceOpenDays(id, body.version, normalizeWeekdays(body.weekdays)),
    );
    await this.audit.record({
      action: 'geo.circuit.open_days_changed',
      targetType: 'circuit',
      targetId: id,
      before: { openDays: before.openDays },
      after: { openDays: circuit.openDays },
    });
    return circuit;
  }

  @Transactional()
  private async archiveInTransaction(
    scope: ScopeContext,
    id: string,
    version: number,
  ): Promise<CircuitDto> {
    const before = await this.get(scope, id);
    if (before.archivedAt) throw new DomainError('CIRCUIT_ARCHIVED', 422, 'Circuit déjà archivé');
    const circuit = toCircuitDto(
      await this.repository.updateCircuit(id, version, { archivedAt: this.clock.now() }),
    );
    await this.audit.record({
      action: 'geo.circuit.archived',
      targetType: 'circuit',
      targetId: id,
      before,
      after: circuit,
    });
    return circuit;
  }
}
