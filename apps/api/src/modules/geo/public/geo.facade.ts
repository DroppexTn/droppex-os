import { Inject, Injectable } from '@nestjs/common';
import type { DelegationRouting } from '../domain/geo.js';
import { GeoRepository, toBranchDto } from '../infrastructure/geo.repository.js';

export type { DelegationRouting } from '../domain/geo.js';

/** Résumé d'une agence pour les autres modules. */
export interface BranchSummary {
  id: string;
  code: string;
  name: string;
  kind: 'HUB' | 'AGENCY';
  archived: boolean;
}

function toSummary(row: Parameters<typeof toBranchDto>[0]): BranchSummary {
  const { id, code, name, kind, archivedAt } = toBranchDto(row);
  return { id, code, name, kind, archived: archivedAt !== null };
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
    return row ? toSummary(row) : null;
  }

  /** Agence de ce code (`SOUSSE`), non supprimée ; `null` sinon. */
  async getBranchByCode(code: string): Promise<BranchSummary | null> {
    const row = await this.repository.findBranchByCode(code);
    return row ? toSummary(row) : null;
  }

  /** Rattachement d'une délégation : circuit principal et agence de ce circuit (décision n° 65). */
  resolveDelegation(delegationId: string): Promise<DelegationRouting | null> {
    return this.repository.delegationRouting(delegationId);
  }

  /**
   * Gouvernorat et délégation à imprimer (bordereaux, DS-03 §5.1), archivées comprises : un colis
   * déjà créé garde son adresse. Les identifiants inconnus sont absents de la table rendue.
   */
  async describePlaces(
    delegationIds: readonly string[],
  ): Promise<Map<string, { delegationName: string; governorateName: string }>> {
    const unique = [...new Set(delegationIds)];
    if (unique.length === 0) return new Map();
    const rows = await this.repository.delegationPlaces(unique);
    return new Map(
      rows.map((row) => [
        row.id,
        { delegationName: row.name, governorateName: row.governorate.name },
      ]),
    );
  }

  /** Codes des agences (`SOUSSE`…), imprimés sur le bordereau (décision n° 118) */
  async branchCodes(branchIds: readonly string[]): Promise<Map<string, string>> {
    const unique = [...new Set(branchIds)];
    if (unique.length === 0) return new Map();
    const rows = await this.repository.branchCodes(unique);
    return new Map(rows.flatMap((row) => (row.code ? [[row.id, row.code] as const] : [])));
  }

  /**
   * Noms du référentiel pour le Smart Paste (DS-03 §4.1) : gouvernorats et délégations non
   * archivées, identifiants et noms seulement.
   */
  referentialNames(): Promise<ReferentialNames> {
    return this.repository.referentialNames();
  }
}

export interface ReferentialNames {
  governorates: { id: string; name: string }[];
  delegations: { id: string; name: string; governorateId: string }[];
}
