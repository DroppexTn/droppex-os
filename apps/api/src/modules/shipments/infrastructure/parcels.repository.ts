import { Inject, Injectable } from '@nestjs/common';
import {
  TransactionHost,
  type PrismaTransactionHost,
} from '../../../core/database/transactions.js';
import { Errors } from '../../../core/errors/domain-error.js';
import { toSkipTake, type PageQuery } from '../../../core/http/pagination.js';
import type {
  Carton,
  ExchangeItem,
  GoodsType,
  Parcel,
  ParcelEvent,
  Prisma,
} from '../../../generated/prisma/client.js';
import type { ParcelDto, ParcelListItemDto, ParcelListQuery } from '../api/parcels.schemas.js';

export type ParcelRow = Parcel & { cartons: Carton[]; exchange: ExchangeItem[] };

const parcelInclude = {
  cartons: { orderBy: { index: 'asc' } },
  exchange: { where: { deletedAt: null } },
} satisfies Prisma.ParcelInclude;

/** Fiche d'un colis (DS-03 §5.2) ; montants en nombres JSON (mêmes bornes que les comptes) */
export function toParcelDto(row: ParcelRow): ParcelDto {
  return {
    ...toParcelListItemDto(row),
    cartons: row.cartons.map((carton) => ({
      index: carton.index,
      total: carton.total,
      ref: carton.ref,
    })),
    exchange: row.exchange[0]
      ? {
          ref: row.exchange[0].ref,
          description: row.exchange[0].description,
          status: row.exchange[0].status,
        }
      : null,
  };
}

export function toParcelListItemDto(row: Parcel): ParcelListItemDto {
  return {
    id: row.id,
    ref: row.ref,
    state: row.state,
    stateAt: row.stateAt.toISOString(),
    recipientName: row.recipientName,
    phone1: row.phone1,
    phone2: row.phone2,
    governorateId: row.governorateId,
    delegationId: row.delegationId,
    addressNote: row.addressNote,
    codMillimes: Number(row.codMillimes),
    deliveryFeeMillimes: Number(row.deliveryFeeMillimes),
    insurance: row.insurance,
    insuranceFeeMillimes:
      row.insuranceFeeMillimes === null ? null : Number(row.insuranceFeeMillimes),
    size: row.sizeDeclared,
    service: row.service,
    cartonsCount: row.cartonsCount,
    goodsTypeId: row.goodsTypeId,
    remark: row.remark,
    subAccountId: row.subAccountId,
    orderId: row.orderId,
    openingAllowed: row.openingAllowed,
    fragile: row.fragile,
    timeSlot: row.timeSlot,
    labelPrintedAt: row.labelPrintedAt?.toISOString() ?? null,
    labelPrintCount: row.labelPrintCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    version: row.version,
  };
}

/** Colis d'un lot de bordereaux, avec ce que le gabarit imprime en plus (échange, marchandise) */
export type LabelParcelRow = Parcel & { exchange: ExchangeItem[]; goodsType: GoodsType };

/** Filtres d'une lecture du compte : périmètre d'abord (DAT §10), puis filtres de l'écran */
export interface ParcelScope {
  accountId: string;
  /** Affectation du membre (DS-04 §3.1 ligne 9) : vide = toutes les boutiques */
  assignedSubAccountIds: readonly string[];
}

function scopeWhere(scope: ParcelScope): Prisma.ParcelWhereInput {
  return {
    accountId: scope.accountId,
    deletedAt: null,
    ...(scope.assignedSubAccountIds.length > 0 && {
      subAccountId: { in: [...scope.assignedSubAccountIds] },
    }),
  };
}

/**
 * Accès à la base des colis (DAT §7 `parcels`). Toutes les lectures excluent les colis supprimés
 * (décision n° 67) et passent par le périmètre du compte.
 */
@Injectable()
export class ParcelsRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {}

  private get db() {
    return this.txHost.tx;
  }

  find(scope: ParcelScope, ref: string): Promise<ParcelRow | null> {
    return this.db.parcel.findFirst({
      where: { ref, ...scopeWhere(scope) },
      include: parcelInclude,
    });
  }

  async list(
    scope: ParcelScope,
    query: ParcelListQuery,
    page: PageQuery,
  ): Promise<{ rows: Parcel[]; total: number }> {
    const where: Prisma.ParcelWhereInput = {
      ...scopeWhere(scope),
      ...(query.tab === 'EXCR' && { state: 'EXCR' as const }),
      ...(query.tab === 'ACTIVE' && { state: { not: 'EXCR' as const } }),
      ...(query.state && { state: query.state }),
      ...(query.governorateId && { governorateId: query.governorateId }),
      ...(query.subAccountId && { subAccountId: query.subAccountId }),
      // Suivi de l'impression (décision n° 119)
      ...(query.printed === 'true' && { labelPrintedAt: { not: null } }),
      ...(query.printed === 'false' && { labelPrintedAt: null }),
      ...(query.from && { createdAt: { gte: new Date(`${query.from}T00:00:00.000Z`) } }),
      ...(query.to && {
        createdAt: {
          ...(query.from && { gte: new Date(`${query.from}T00:00:00.000Z`) }),
          lt: new Date(new Date(`${query.to}T00:00:00.000Z`).getTime() + 86_400_000),
        },
      }),
      ...(query.q && {
        OR: [
          { ref: { contains: query.q.toUpperCase() } },
          { recipientName: { contains: query.q, mode: 'insensitive' as const } },
          { phone1: { contains: query.q } },
          { phone2: { contains: query.q } },
        ],
      }),
    };
    const [rows, total] = await Promise.all([
      this.db.parcel.findMany({
        where,
        orderBy: { id: 'desc' },
        ...toSkipTake(page),
      }),
      this.db.parcel.count({ where }),
    ]);
    return { rows, total };
  }

  create(
    data: Prisma.ParcelUncheckedCreateInput,
    cartons: { index: number; total: number; ref: string }[],
    exchange: { ref: string; description: string } | null,
  ): Promise<ParcelRow> {
    return this.db.parcel.create({
      data: {
        ...data,
        cartons: { create: cartons },
        ...(exchange && { exchange: { create: exchange } }),
      },
      include: parcelInclude,
    });
  }

  /** Modification conditionnée par `version` : 0 ligne = modifiée entre-temps (409, DAT §8) */
  async update(
    id: string,
    version: number,
    data: Prisma.ParcelUncheckedUpdateManyInput,
  ): Promise<void> {
    const { count } = await this.db.parcel.updateMany({
      where: { id, version, deletedAt: null },
      data: { ...data, version: { increment: 1 } },
    });
    if (count === 0) throw Errors.versionConflict();
  }

  /**
   * Sous-étiquettes remplacées en bloc quand le nombre de cartons change (lignes dérivées du
   * brouillon, exception de la décision n° 67, comme les jours d'ouverture d'un circuit)
   */
  async replaceCartons(
    parcelId: string,
    cartons: { index: number; total: number; ref: string }[],
  ): Promise<void> {
    await this.db.carton.deleteMany({ where: { parcelId } });
    await this.db.carton.createMany({ data: cartons.map((carton) => ({ parcelId, ...carton })) });
  }

  /** L'échange actif du colis, s'il existe */
  findExchange(parcelId: string): Promise<ExchangeItem | null> {
    return this.db.exchangeItem.findFirst({ where: { parcelId, deletedAt: null } });
  }

  createExchange(parcelId: string, ref: string, description: string): Promise<ExchangeItem> {
    return this.db.exchangeItem.create({ data: { parcelId, ref, description } });
  }

  async updateExchangeDescription(id: string, description: string): Promise<void> {
    await this.db.exchangeItem.update({ where: { id }, data: { description } });
  }

  /** Suppression douce de l'échange (décision n° 67) : le service du brouillon quitte l'échange */
  async softDeleteExchange(id: string, at: Date): Promise<void> {
    await this.db.exchangeItem.update({ where: { id }, data: { deletedAt: at } });
  }

  /** Suppression douce du brouillon (décision n° 67) ; la référence n'est pas réutilisée */
  softDelete(id: string, version: number, at: Date): Promise<void> {
    return this.update(id, version, { deletedAt: at });
  }

  /** Journal du colis (DAT §7 `parcel_events`) : ajout seulement, déclencheur en base */
  async addEvent(data: Prisma.ParcelEventUncheckedCreateInput): Promise<void> {
    await this.db.parcelEvent.create({ data });
  }

  listEvents(parcelId: string): Promise<ParcelEvent[]> {
    return this.db.parcelEvent.findMany({
      where: { parcelId },
      orderBy: { occurredAt: 'asc' },
    });
  }

  /** Dernier colis du compte vers ce numéro (DS-03 §4.2, auto-complétion) */
  lastForPhone(scope: ParcelScope, phone: string): Promise<Parcel | null> {
    return this.db.parcel.findFirst({
      where: { ...scopeWhere(scope), phone1: phone },
      orderBy: { id: 'desc' },
    });
  }

  /**
   * Colis demandés à l'impression et visibles par le membre (périmètre et affectation, DS-04 §3.1
   * ligne 9), avec leur nombre d'étiquettes (cartons et échange actif). Tous les états : DS-03 §8
   * permet de réimprimer à tout moment.
   */
  async findForLabelRequest(
    scope: ParcelScope,
    ids: readonly string[],
  ): Promise<{ id: string; ref: string; cartonsCount: number; hasExchange: boolean }[]> {
    const rows = await this.db.parcel.findMany({
      where: { id: { in: [...ids] }, ...scopeWhere(scope) },
      select: {
        id: true,
        ref: true,
        cartonsCount: true,
        _count: { select: { exchange: { where: { deletedAt: null } } } },
      },
    });
    return rows.map((row) => ({
      id: row.id,
      ref: row.ref,
      cartonsCount: row.cartonsCount,
      hasExchange: row._count.exchange > 0,
    }));
  }

  /** Colis d'un lot pour le rendu (worker), dans l'ordre de la demande ; supprimés entre-temps absents */
  async findForLabels(accountId: string, ids: readonly string[]): Promise<LabelParcelRow[]> {
    const rows = await this.db.parcel.findMany({
      where: { id: { in: [...ids] }, accountId, deletedAt: null },
      include: { exchange: { where: { deletedAt: null } }, goodsType: true },
    });
    const byId = new Map(rows.map((row) => [row.id, row]));
    return ids.flatMap((id) => byId.get(id) ?? []);
  }

  /**
   * Bordereaux imprimés (décision n° 119) : date et compteur, sans toucher à `version` (imprimer
   * n'est pas modifier : un formulaire ouvert sur le brouillon reste valable)
   */
  async markPrinted(ids: readonly string[], at: Date): Promise<void> {
    await this.db.parcel.updateMany({
      where: { id: { in: [...ids] }, deletedAt: null },
      data: { labelPrintedAt: at, labelPrintCount: { increment: 1 } },
    });
  }

  listGoodsTypes(): Promise<GoodsType[]> {
    return this.db.goodsType.findMany({ where: { active: true }, orderBy: { sort: 'asc' } });
  }

  findGoodsType(id: string): Promise<GoodsType | null> {
    return this.db.goodsType.findFirst({ where: { id, active: true } });
  }
}
