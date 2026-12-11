import { Inject, Injectable } from '@nestjs/common';
import { AuditService } from '../../../core/audit/audit.service.js';
import { CLOCK, type Clock } from '../../../core/clock/clock.js';
import { Transactional } from '../../../core/database/transactions.js';
import { DomainError, Errors } from '../../../core/errors/domain-error.js';
import {
  assertBranchInScope,
  branchFilter,
  canSeeBranch,
  type ScopeContext,
} from '../../../core/scope/scope.js';
import type {
  CircuitDelegationDto,
  CircuitDto,
  CreateCircuitBody,
  SetCircuitDelegationsBody,
  SetDelegationCircuitBody,
  DelegationDto,
  SetOpenDaysBody,
  UpdateCircuitBody,
} from '../api/geo.schemas.js';
import { normalizeWeekdays } from '../domain/geo.js';
import { isUniqueViolation } from '../../../core/database/prisma-errors.js';
import { GeoRepository, toCircuitDto, toDelegationDto } from '../infrastructure/geo.repository.js';
import { GeoCache } from './geo-cache.js';

/** Erreur rangée sous le champ `delegationIds` du formulaire */
const delegationsProblem = (code: string, message: string) =>
  new DomainError(code, 422, message, [{ path: 'delegationIds', code, message }]);

/** Erreur rangée sous le champ `circuitId` de la fenêtre d'une délégation */
const circuitProblem = (code: string, message: string) =>
  new DomainError(code, 422, message, [{ path: 'circuitId', code, message }]);

const codeTaken = () =>
  new DomainError('CIRCUIT_CODE_TAKEN', 409, 'Code de circuit déjà utilisé dans cette agence');

/**
 * Matrice des circuits d'une agence (DS-08 §5.1 ; ligne 2.4 de la matrice Ops, DS-08 §1 ;
 * décision n° 38) : lecture, création et modification dans le périmètre de l'agence (404 hors périmètre,
 * DAT §10). Les droits (READ, WRITE, APPROVE) sont vérifiés par la route.
 * Le circuit est le seul rattachement d'une délégation à une agence, et sa zone A/B/C porte le délai
 * (DS-02 §2.1, DS-08 §5.1 ; décision n° 65).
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

  /** Délégations du circuit (404 hors périmètre). */
  async listDelegations(scope: ScopeContext, id: string): Promise<CircuitDelegationDto[]> {
    await this.get(scope, id);
    return this.repository.listCircuitDelegations(id);
  }

  /** Délégations du circuit, liste complète : ajout, retrait, déplacement (décision n° 65). */
  async setDelegations(
    scope: ScopeContext,
    id: string,
    body: SetCircuitDelegationsBody,
  ): Promise<CircuitDto> {
    const circuit = await this.setDelegationsInTransaction(scope, id, body);
    await this.cache.invalidate();
    return circuit;
  }

  /**
   * Circuit d'une délégation choisi depuis la délégation (décision n° 66) : même règle que la liste
   * du circuit (décision n° 65) ; un circuit hors périmètre ou archivé est refusé, une délégation d'un
   * circuit hors périmètre ne se prend pas. Les deux circuits concernés changent de version.
   */
  async setDelegationCircuit(
    scope: ScopeContext,
    delegationId: string,
    body: SetDelegationCircuitBody,
  ): Promise<DelegationDto> {
    const delegation = await this.setDelegationCircuitInTransaction(scope, delegationId, body);
    await this.cache.invalidate();
    return delegation;
  }

  /**
   * Archivage (jamais de suppression) : « Complet » de la ligne 2.4, donc APPROVE sur la route. Les
   * délégations du circuit sont détachées : un circuit archivé ne rattache plus rien (décision n° 65).
   */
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
  private async setDelegationsInTransaction(
    scope: ScopeContext,
    id: string,
    { version, delegationIds }: SetCircuitDelegationsBody,
  ): Promise<CircuitDto> {
    const before = await this.get(scope, id);
    if (before.archivedAt) throw new DomainError('CIRCUIT_ARCHIVED', 422, 'Circuit archivé');
    const rows = await this.repository.findDelegationsWithCircuit(delegationIds);
    if (rows.length !== delegationIds.length || rows.some((r) => r.archivedAt)) {
      throw delegationsProblem('DELEGATION_NOT_FOUND', 'Délégation inconnue ou archivée');
    }
    // Une délégation d'un circuit d'une autre agence hors périmètre ne se prend pas
    const moved = rows.filter((r) => r.defaultCircuitId !== null && r.defaultCircuitId !== id);
    if (moved.some((r) => r.defaultCircuit && !canSeeBranch(scope, r.defaultCircuit.branchId))) {
      throw delegationsProblem(
        'DELEGATION_IN_FOREIGN_CIRCUIT',
        "Délégation déjà rattachée au circuit d'une autre agence",
      );
    }
    await this.repository.touchCircuit(id, version);
    const current = new Set(await this.repository.circuitDelegationIds(id));
    const wanted = new Set(delegationIds);
    const added = rows.filter((r) => r.defaultCircuitId !== id).map((r) => r.id);
    const removed = [...current].filter((d) => !wanted.has(d));
    await this.repository.setDelegationsCircuit(added, id);
    await this.repository.setDelegationsCircuit(removed, null);
    const circuit = toCircuitDto((await this.repository.findCircuit(id))!);
    await this.audit.record({
      action: 'geo.circuit.delegations_changed',
      targetType: 'circuit',
      targetId: id,
      before: { delegationIds: [...current] },
      after: {
        delegationIds,
        added,
        removed,
        moved: moved.map((r) => ({ id: r.id, fromCircuitId: r.defaultCircuitId })),
      },
    });
    return circuit;
  }

  @Transactional()
  private async setDelegationCircuitInTransaction(
    scope: ScopeContext,
    delegationId: string,
    { version, circuitId }: SetDelegationCircuitBody,
  ): Promise<DelegationDto> {
    const current = await this.repository.findDelegation(delegationId);
    if (!current || current.archivedAt) throw Errors.notFound();
    const fromCircuitId = current.defaultCircuitId;
    if (current.defaultCircuit && !canSeeBranch(scope, current.defaultCircuit.branchId)) {
      throw circuitProblem(
        'DELEGATION_IN_FOREIGN_CIRCUIT',
        "Délégation déjà rattachée au circuit d'une autre agence",
      );
    }
    if (circuitId) {
      const target = await this.repository.findCircuit(circuitId);
      // Un circuit hors périmètre se présente comme inconnu (DAT §10)
      if (!target || !canSeeBranch(scope, target.branchId)) {
        throw circuitProblem('CIRCUIT_NOT_FOUND', 'Circuit inconnu');
      }
      if (target.archivedAt) throw circuitProblem('CIRCUIT_ARCHIVED', 'Circuit archivé');
    }
    const row = await this.repository.updateDelegation(delegationId, version, {
      defaultCircuitId: circuitId,
    });
    if (fromCircuitId !== circuitId) {
      for (const id of [fromCircuitId, circuitId]) {
        if (id) await this.repository.bumpCircuitVersion(id);
      }
    }
    const delegation = toDelegationDto(row);
    await this.audit.record({
      action: 'geo.delegation.circuit_changed',
      targetType: 'delegation',
      targetId: delegationId,
      before: { circuitId: fromCircuitId },
      after: { circuitId },
    });
    return delegation;
  }

  @Transactional()
  private async archiveInTransaction(
    scope: ScopeContext,
    id: string,
    version: number,
  ): Promise<CircuitDto> {
    const before = await this.get(scope, id);
    if (before.archivedAt) throw new DomainError('CIRCUIT_ARCHIVED', 422, 'Circuit déjà archivé');
    const detached = await this.repository.circuitDelegationIds(id);
    await this.repository.updateCircuit(id, version, { archivedAt: this.clock.now() });
    await this.repository.setDelegationsCircuit(detached, null);
    const circuit = toCircuitDto((await this.repository.findCircuit(id))!);
    await this.audit.record({
      action: 'geo.circuit.archived',
      targetType: 'circuit',
      targetId: id,
      before,
      after: { ...circuit, detachedDelegationIds: detached },
    });
    return circuit;
  }
}
