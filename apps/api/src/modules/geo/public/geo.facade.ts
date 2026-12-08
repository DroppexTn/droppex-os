import { Inject, Injectable } from '@nestjs/common';
import type { DelegationRouting } from '../domain/geo.js';
import { GeoRepository, toBranchDto } from '../infrastructure/geo.repository.js';

export type { DelegationRouting } from '../domain/geo.js';
export type { DeliveryDelay, DeliveryDelayKind } from '../domain/delivery-delay.js';

/** Résumé d'une agence pour les autres modules. */
export interface BranchSummary {
  id: string;
  code: string;
  name: string;
  kind: 'HUB' | 'AGENCY';
  archived: boolean;
}

/**
 * Façade du module `geo` (DAT §5, §6) : seul point d'entrée des autres modules.
 * `geo` est dans la couche basse : il n'appelle aucun autre module.
 */
@Injectable()
export class GeoFacade {
  constructor(@Inject(GeoRepository) private readonly repository: GeoRepository) {}

  /** Toutes ces agences existent-elles et sont-elles actives ? */
  async activeBranchesExist(ids: readonly string[]): Promise<boolean> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return true;
    return (await this.repository.countActiveBranches(unique)) === unique.length;
  }

  async getBranch(id: string): Promise<BranchSummary | null> {
    const row = await this.repository.findBranch(id);
    if (!row) return null;
    const { code, name, kind, archivedAt } = toBranchDto(row);
    return { id, code, name, kind, archived: archivedAt !== null };
  }

  /** Rattachement stocké d'une délégation : agence, circuit par défaut (sans arbitrage, question n° 32). */
  resolveDelegation(delegationId: string): Promise<DelegationRouting | null> {
    return this.repository.delegationRouting(delegationId);
  }
}
