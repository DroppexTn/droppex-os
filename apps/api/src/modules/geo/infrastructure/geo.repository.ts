import { Inject, Injectable } from '@nestjs/common';
import {
  TransactionHost,
  type PrismaTransactionHost,
} from '../../../core/database/transactions.js';
import { Errors } from '../../../core/errors/domain-error.js';
import type { Prisma } from '../../../generated/prisma/client.js';
import type { BranchDto, CircuitDto, DelegationDto, GovernorateDto } from '../api/geo.schemas.js';
import type { DeliveryDelay } from '../domain/delivery-delay.js';
import type { DelegationRouting } from '../domain/geo.js';

type Decimalish = Prisma.Decimal | null;
const toNumber = (value: Decimalish) => (value === null ? null : value.toNumber());

type BranchRow = Prisma.BranchGetPayload<object>;
type CircuitRow = Prisma.CircuitGetPayload<{ include: { openDays: true } }>;
type DelegationRow = Prisma.DelegationGetPayload<object>;

export const toBranchDto = (row: BranchRow): BranchDto => ({
  id: row.id,
  code: row.code,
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
  code: row.code,
  name: row.name,
  zone: row.zone,
  openDays: row.openDays.map((d) => d.weekday).sort((a, b) => a - b),
  version: row.version,
  archivedAt: row.archivedAt?.toISOString() ?? null,
});

export const toDelegationDto = (row: DelegationRow): DelegationDto => ({
  id: row.id,
  governorateId: row.governorateId,
  name: row.name,
  centerLat: toNumber(row.centerLat),
  centerLng: toNumber(row.centerLng),
  branchId: row.branchId,
  defaultCircuitId: row.defaultCircuitId,
  delivery: toDeliveryDelay(row),
  version: row.version,
});

export const toDeliveryDelay = (row: DelegationRow): DeliveryDelay => ({
  kind: row.deliveryDelayKind,
  minHours: row.deliveryMinHours,
  maxHours: row.deliveryMaxHours,
  perWeek: toNumber(row.deliveriesPerWeek),
  label: row.deliveryDelayLabel,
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
  zoneCount: row._count.delegations,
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
      include: { delegations: { where: { archivedAt: null }, orderBy: { name: 'asc' } } },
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
    const rows = await this.db.delegation.findMany({ where: { id: { in: ids.map((r) => r.id) } } });
    const order = new Map(ids.map((r, index) => [r.id, index]));
    return rows.sort((a, b) => order.get(a.id)! - order.get(b.id)!).map(toDelegationDto);
  }

  findDelegation(id: string) {
    return this.db.delegation.findUnique({ where: { id } });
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
    return this.db.delegation.findUniqueOrThrow({ where: { id } });
  }

  async delegationRouting(id: string): Promise<DelegationRouting | null> {
    const row = await this.db.delegation.findUnique({ where: { id } });
    return row
      ? {
          delegationId: row.id,
          governorateId: row.governorateId,
          branchId: row.branchId,
          defaultCircuitId: row.defaultCircuitId,
          delivery: toDeliveryDelay(row),
          archived: row.archivedAt !== null,
        }
      : null;
  }

  listBranches(includeArchived: boolean) {
    return this.db.branch.findMany({
      where: includeArchived ? {} : { archivedAt: null },
      orderBy: { code: 'asc' },
    });
  }

  findBranch(id: string) {
    return this.db.branch.findUnique({ where: { id } });
  }

  countActiveBranches(ids: readonly string[]) {
    return this.db.branch.count({ where: { id: { in: [...ids] }, archivedAt: null } });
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
        where: { id, version },
        data: { ...data, version: { increment: 1 } },
      }),
    );
    return this.db.branch.findUniqueOrThrow({ where: { id } });
  }

  listCircuits(where: Prisma.CircuitWhereInput) {
    return this.db.circuit.findMany({
      where,
      include: { openDays: true },
      orderBy: [{ branchId: 'asc' }, { code: 'asc' }],
    });
  }

  findCircuit(id: string) {
    return this.db.circuit.findUnique({ where: { id }, include: { openDays: true } });
  }

  createCircuit(data: Prisma.CircuitUncheckedCreateInput, weekdays: number[]) {
    return this.db.circuit.create({
      data: { ...data, openDays: { create: weekdays.map((weekday) => ({ weekday })) } },
      include: { openDays: true },
    });
  }

  async updateCircuit(
    id: string,
    version: number,
    data: Prisma.CircuitUncheckedUpdateInput,
  ): Promise<CircuitRow> {
    await this.bumpVersion(
      this.db.circuit.updateMany({
        where: { id, version },
        data: { ...data, version: { increment: 1 } },
      }),
    );
    return this.db.circuit.findUniqueOrThrow({ where: { id }, include: { openDays: true } });
  }

  async replaceOpenDays(id: string, version: number, weekdays: number[]): Promise<CircuitRow> {
    await this.bumpVersion(
      this.db.circuit.updateMany({ where: { id, version }, data: { version: { increment: 1 } } }),
    );
    await this.db.circuitOpenDay.deleteMany({ where: { circuitId: id } });
    await this.db.circuitOpenDay.createMany({
      data: weekdays.map((weekday) => ({ circuitId: id, weekday })),
    });
    return this.db.circuit.findUniqueOrThrow({ where: { id }, include: { openDays: true } });
  }

  /** Mise à jour conditionnée par `version` : 0 ligne = modifié entre-temps (409, DAT §8). */
  private async bumpVersion(update: Promise<{ count: number }>): Promise<void> {
    const { count } = await update;
    if (count === 0) throw Errors.versionConflict();
  }
}
