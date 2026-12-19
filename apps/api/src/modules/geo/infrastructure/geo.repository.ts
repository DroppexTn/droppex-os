import { Inject, Injectable } from '@nestjs/common';
import {
  TransactionHost,
  type PrismaTransactionHost,
} from '../../../core/database/transactions.js';
import { Errors } from '../../../core/errors/domain-error.js';
import type { Prisma } from '../../../generated/prisma/client.js';
import type {
  BranchDto,
  CircuitDelegationDto,
  CircuitDto,
  DelegationDto,
  GovernorateDto,
} from '../api/geo.schemas.js';
import { branchOfCircuit, type DelegationRouting } from '../domain/geo.js';

type Decimalish = Prisma.Decimal | null;
const toNumber = (value: Decimalish) => (value === null ? null : value.toNumber());

type BranchRow = Prisma.BranchGetPayload<object>;
/** Circuit avec ses jours et son nombre de délégations actives */
const circuitInclude = {
  openDays: true,
  _count: { select: { delegations: { where: { archivedAt: null } } } },
} satisfies Prisma.CircuitInclude;
type CircuitRow = Prisma.CircuitGetPayload<{ include: typeof circuitInclude }>;
/** Délégation avec l'agence de son circuit, seul rattachement (décision n° 65) */
const delegationInclude = {
  defaultCircuit: { select: { branchId: true, deletedAt: true } },
} satisfies Prisma.DelegationInclude;
type DelegationRow = Prisma.DelegationGetPayload<{ include: typeof delegationInclude }>;

export const toBranchDto = (row: BranchRow): BranchDto => ({
  id: row.id,
  // Vide seulement pour une agence supprimée, jamais lue (décision n° 68)
  code: row.code ?? '',
  name: row.name,
  kind: row.kind,
  address: row.address,
  lat: toNumber(row.lat),
  lng: toNumber(row.lng),
  version: row.version,
  archivedAt: row.archivedAt?.toISOString() ?? null,
});

export const toCircuitDto = (row: CircuitRow): CircuitDto => ({
  id: row.id,
  branchId: row.branchId,
  // Vide seulement pour un circuit supprimé, jamais lu (décision n° 69)
  code: row.code ?? '',
  name: row.name,
  zone: row.zone,
  openDays: row.openDays.map((d) => d.weekday).sort((a, b) => a - b),
  delegationCount: row._count.delegations,
  version: row.version,
});

export const toDelegationDto = (row: DelegationRow): DelegationDto => ({
  id: row.id,
  governorateId: row.governorateId,
  name: row.name,
  centerLat: toNumber(row.centerLat),
  centerLng: toNumber(row.centerLng),
  defaultCircuitId: row.defaultCircuitId,
  branchId: branchOfCircuit(row.defaultCircuit),
  version: row.version,
});

const governorateSelect = {
  id: true,
  code: true,
  name: true,
  version: true,
  _count: { select: { delegations: { where: { archivedAt: null } } } },
} satisfies Prisma.GovernorateSelect;
type GovernorateRow = Prisma.GovernorateGetPayload<{ select: typeof governorateSelect }>;

const toGovernorateDto = (row: GovernorateRow): GovernorateDto => ({
  id: row.id,
  code: row.code,
  name: row.name,
  delegationCount: row._count.delegations,
  version: row.version,
});

/** Seul accès à la base du module `geo` (DAT §6 « infrastructure »). */
@Injectable()
export class GeoRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {}

  private get db() {
    return this.txHost.tx;
  }

  async listGovernorates(): Promise<GovernorateDto[]> {
    const rows = await this.db.governorate.findMany({
      orderBy: { code: 'asc' },
      select: governorateSelect,
    });
    return rows.map(toGovernorateDto);
  }

  async findGovernorate(code: string): Promise<GovernorateDto | null> {
    const row = await this.db.governorate.findUnique({
      where: { code },
      select: governorateSelect,
    });
    return row && toGovernorateDto(row);
  }

  async updateGovernorate(
    id: string,
    version: number,
    data: { name: string },
  ): Promise<GovernorateDto> {
    await this.bumpVersion(
      this.db.governorate.updateMany({
        where: { id, version },
        data: { ...data, version: { increment: 1 } },
      }),
    );
    return toGovernorateDto(
      await this.db.governorate.findUniqueOrThrow({ where: { id }, select: governorateSelect }),
    );
  }

  async listDelegations(governorateCode: string): Promise<DelegationDto[] | null> {
    const governorate = await this.db.governorate.findUnique({
      where: { code: governorateCode },
      include: {
        delegations: {
          where: { archivedAt: null },
          orderBy: { name: 'asc' },
          include: delegationInclude,
        },
      },
    });
    return governorate ? governorate.delegations.map(toDelegationDto) : null;
  }

  /** Recherche tolérante aux fautes (pg_trgm, DAT §4) : contient, ou ressemble au texte saisi. */
  async searchDelegations(query: string, governorateCode?: string): Promise<DelegationDto[]> {
    const ids = await this.db.$queryRaw<{ id: string }[]>`
      SELECT d.id
      FROM geo.delegations d
      JOIN geo.governorates g ON g.id = d.governorate_id
      WHERE d.archived_at IS NULL
        AND (d.name ILIKE '%' || ${query} || '%' OR d.name % ${query})
        AND (${governorateCode ?? null}::text IS NULL OR g.code = ${governorateCode ?? null})
      ORDER BY similarity(d.name, ${query}) DESC, d.name
      LIMIT 20`;
    if (ids.length === 0) return [];
    const rows = await this.db.delegation.findMany({
      where: { id: { in: ids.map((r) => r.id) } },
      include: delegationInclude,
    });
    const order = new Map(ids.map((r, index) => [r.id, index]));
    return rows.sort((a, b) => order.get(a.id)! - order.get(b.id)!).map(toDelegationDto);
  }

  findDelegation(id: string) {
    return this.db.delegation.findUnique({ where: { id }, include: delegationInclude });
  }

  async updateDelegation(
    id: string,
    version: number,
    data: Prisma.DelegationUncheckedUpdateInput,
  ): Promise<DelegationRow> {
    await this.bumpVersion(
      this.db.delegation.updateMany({
        where: { id, version },
        data: { ...data, version: { increment: 1 } },
      }),
    );
    return this.db.delegation.findUniqueOrThrow({ where: { id }, include: delegationInclude });
  }

  async delegationRouting(id: string): Promise<DelegationRouting | null> {
    const row = await this.findDelegation(id);
    return row
      ? {
          delegationId: row.id,
          governorateId: row.governorateId,
          defaultCircuitId: row.defaultCircuitId,
          branchId: branchOfCircuit(row.defaultCircuit),
          archived: row.archivedAt !== null,
        }
      : null;
  }

  /** Noms du référentiel pour le Smart Paste (DS-03 §4.1) : délégations non archivées. */
  async referentialNames(): Promise<{
    governorates: { id: string; name: string }[];
    delegations: { id: string; name: string; governorateId: string }[];
  }> {
    const [governorates, delegations] = await Promise.all([
      this.db.governorate.findMany({ select: { id: true, name: true }, orderBy: { code: 'asc' } }),
      this.db.delegation.findMany({
        where: { archivedAt: null },
        select: { id: true, name: true, governorateId: true },
        orderBy: { name: 'asc' },
      }),
    ]);
    return { governorates, delegations };
  }

  /** Noms de délégations et de leur gouvernorat, archivées comprises (documents imprimés) */
  delegationPlaces(ids: readonly string[]) {
    return this.db.delegation.findMany({
      where: { id: { in: [...ids] } },
      select: { id: true, name: true, governorate: { select: { name: true } } },
    });
  }

  /** Codes d'agences (une agence supprimée n'a plus de code, décision n° 68) */
  branchCodes(ids: readonly string[]) {
    return this.db.branch.findMany({
      where: { id: { in: [...ids] }, deletedAt: null },
      select: { id: true, code: true },
    });
  }

  /** Agences non supprimées (décision n° 68), archivées comprises ou non. */
  listBranches(includeArchived: boolean) {
    return this.db.branch.findMany({
      where: includeArchived ? { deletedAt: null } : { archivedAt: null, deletedAt: null },
      orderBy: { code: 'asc' },
    });
  }

  /** Agence non supprimée (décision n° 68) ; `null` sinon. */
  findBranch(id: string) {
    return this.db.branch.findFirst({ where: { id, deletedAt: null } });
  }

  /** Agence non supprimée de ce code ; `null` sinon. */
  findBranchByCode(code: string) {
    return this.db.branch.findFirst({ where: { code, deletedAt: null } });
  }

  /**
   * Agences actives parmi `ids`, sous verrou partagé : une suppression en cours (verrou exclusif,
   * `lockBranch`) attend la fin de l'attribution, et inversement (décision n° 68).
   */
  async countActiveBranches(ids: readonly string[]): Promise<number> {
    const rows = await this.db.$queryRaw<{ id: string }[]>`
      SELECT id FROM geo.branches
      WHERE id = ANY(${[...ids]}::uuid[]) AND archived_at IS NULL AND deleted_at IS NULL
      FOR SHARE`;
    return rows.length;
  }

  /** Verrou exclusif de la ligne de l'agence, avant les contrôles de sa suppression. */
  async lockBranch(id: string): Promise<void> {
    await this.db.$queryRaw`SELECT id FROM geo.branches WHERE id = ${id}::uuid FOR UPDATE`;
  }

  /** Circuits non supprimés de l'agence (décision n° 69). */
  countActiveCircuits(branchId: string): Promise<number> {
    return this.db.circuit.count({ where: { branchId, deletedAt: null } });
  }

  /**
   * Suppression douce (décisions n° 67 et 68) : la ligne reste pour l'historique, le code est libéré.
   * Conditionnée par `version` (409 sinon).
   */
  async softDeleteBranch(id: string, version: number, at: Date): Promise<void> {
    await this.bumpVersion(
      this.db.branch.updateMany({
        where: { id, version, deletedAt: null },
        data: { deletedAt: at, code: null, version: { increment: 1 } },
      }),
    );
  }

  createBranch(data: Prisma.BranchUncheckedCreateInput) {
    return this.db.branch.create({ data });
  }

  async updateBranch(
    id: string,
    version: number,
    data: Prisma.BranchUncheckedUpdateInput,
  ): Promise<BranchRow> {
    await this.bumpVersion(
      this.db.branch.updateMany({
        where: { id, version, deletedAt: null },
        data: { ...data, version: { increment: 1 } },
      }),
    );
    return this.db.branch.findUniqueOrThrow({ where: { id } });
  }

  /** Circuits non supprimés (décision n° 69). */
  listCircuits(where: Prisma.CircuitWhereInput) {
    return this.db.circuit.findMany({
      where: { ...where, deletedAt: null },
      include: circuitInclude,
      orderBy: [{ branchId: 'asc' }, { code: 'asc' }],
    });
  }

  /** Circuit non supprimé (décision n° 69) ; `null` sinon. */
  findCircuit(id: string) {
    return this.db.circuit.findFirst({ where: { id, deletedAt: null }, include: circuitInclude });
  }

  createCircuit(data: Prisma.CircuitUncheckedCreateInput, weekdays: number[]) {
    return this.db.circuit.create({
      data: { ...data, openDays: { create: weekdays.map((weekday) => ({ weekday })) } },
      include: circuitInclude,
    });
  }

  async updateCircuit(
    id: string,
    version: number,
    data: Prisma.CircuitUncheckedUpdateInput,
  ): Promise<CircuitRow> {
    await this.bumpVersion(
      this.db.circuit.updateMany({
        where: { id, version, deletedAt: null },
        data: { ...data, version: { increment: 1 } },
      }),
    );
    return this.db.circuit.findUniqueOrThrow({ where: { id }, include: circuitInclude });
  }

  async replaceOpenDays(id: string, version: number, weekdays: number[]): Promise<CircuitRow> {
    await this.bumpVersion(
      this.db.circuit.updateMany({
        where: { id, version, deletedAt: null },
        data: { version: { increment: 1 } },
      }),
    );
    await this.db.circuitOpenDay.deleteMany({ where: { circuitId: id } });
    await this.db.circuitOpenDay.createMany({
      data: weekdays.map((weekday) => ({ circuitId: id, weekday })),
    });
    return this.db.circuit.findUniqueOrThrow({ where: { id }, include: circuitInclude });
  }

  /** Délégations actives d'un circuit, par gouvernorat puis par nom. */
  async listCircuitDelegations(circuitId: string): Promise<CircuitDelegationDto[]> {
    const rows = await this.db.delegation.findMany({
      where: { defaultCircuitId: circuitId, archivedAt: null },
      include: { governorate: { select: { code: true, name: true } } },
      orderBy: [{ governorate: { name: 'asc' } }, { name: 'asc' }],
    });
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      governorateCode: row.governorate.code,
      governorateName: row.governorate.name,
      version: row.version,
    }));
  }

  /** Délégations demandées, avec le circuit qui les porte aujourd'hui. */
  findDelegationsWithCircuit(ids: readonly string[]) {
    return this.db.delegation.findMany({
      where: { id: { in: [...ids] } },
      select: {
        id: true,
        archivedAt: true,
        defaultCircuitId: true,
        defaultCircuit: { select: { branchId: true } },
      },
    });
  }

  /** Rattache des délégations à un circuit, ou les détache (null) ; chacune change de version. */
  async setDelegationsCircuit(ids: readonly string[], circuitId: string | null): Promise<void> {
    if (ids.length === 0) return;
    await this.db.delegation.updateMany({
      where: { id: { in: [...ids] } },
      data: { defaultCircuitId: circuitId, version: { increment: 1 } },
    });
  }

  /** Version du circuit vérifiée et augmentée (409 sinon), sans autre changement. */
  async touchCircuit(id: string, version: number): Promise<CircuitRow> {
    await this.bumpVersion(
      this.db.circuit.updateMany({
        where: { id, version, deletedAt: null },
        data: { version: { increment: 1 } },
      }),
    );
    return this.db.circuit.findUniqueOrThrow({ where: { id }, include: circuitInclude });
  }

  /**
   * Suppression douce (décisions n° 67 et 69) : la ligne reste pour l'historique, le code est libéré
   * dans l'agence. Conditionnée par `version` (409 sinon).
   */
  async softDeleteCircuit(id: string, version: number, at: Date): Promise<void> {
    await this.bumpVersion(
      this.db.circuit.updateMany({
        where: { id, version, deletedAt: null },
        data: { deletedAt: at, code: null, version: { increment: 1 } },
      }),
    );
  }

  /** Version d'un circuit augmentée sans contrôle : sa liste de délégations a changé. */
  async bumpCircuitVersion(id: string): Promise<void> {
    await this.db.circuit.update({ where: { id }, data: { version: { increment: 1 } } });
  }

  /** Ids des délégations actives d'un circuit. */
  async circuitDelegationIds(circuitId: string): Promise<string[]> {
    const rows = await this.db.delegation.findMany({
      where: { defaultCircuitId: circuitId, archivedAt: null },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  /** Mise à jour conditionnée par `version` : 0 ligne = modifié entre-temps (409, DAT §8). */
  private async bumpVersion(update: Promise<{ count: number }>): Promise<void> {
    const { count } = await update;
    if (count === 0) throw Errors.versionConflict();
  }
}
