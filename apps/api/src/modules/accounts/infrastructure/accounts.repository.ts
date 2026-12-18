import { Inject, Injectable } from '@nestjs/common';
import {
  TransactionHost,
  type PrismaTransactionHost,
} from '../../../core/database/transactions.js';
import { Errors } from '../../../core/errors/domain-error.js';
import { toSkipTake } from '../../../core/http/pagination.js';
import type { FileMeta } from '../../../core/files/files.service.js';
import type { Prisma } from '../../../generated/prisma/client.js';
import type { AccountDto, AccountSummaryDto } from '../api/accounts.schemas.js';
import type { AccountOffer, AccountStatus, DocumentKind } from '../domain/account-rules.js';

const activePickupAddresses = {
  pickupAddresses: { where: { deletedAt: null }, orderBy: { createdAt: 'asc' } },
  documents: { where: { deletedAt: null }, orderBy: { createdAt: 'asc' } },
} satisfies Prisma.AccountInclude;

export type AccountRow = Prisma.AccountGetPayload<{ include: typeof activePickupAddresses }>;

export interface AccountListFilter {
  /** Agences visibles ; undefined = toutes (périmètre global, décision n° 85) */
  branchIds?: readonly string[];
  q?: string;
  /** Commerciaux responsables dont le nom correspond à `q` (décision n° 93) */
  salesRepIdsMatchingQ?: readonly string[];
  branchId?: string;
  offer?: AccountOffer;
  status?: AccountStatus;
  /** Commercial responsable ; `null` = comptes sans responsable (décision n° 93) */
  salesRepId?: string | null;
}

/** Page demandée (décision n° 96) */
export interface AccountPageRequest {
  page: number;
  pageSize: number;
}

export interface PickupAddressData {
  label: string | null;
  address: string;
  delegationId: string;
}

/** Date `AAAA-MM-JJ` vers la colonne `DATE` (minuit UTC, sans fuseau) */
export const toDbDate = (date: string | null): Date | null =>
  date === null ? null : new Date(`${date}T00:00:00.000Z`);

/** Fichiers des images du compte, à lire avant `toAccountDto` */
export const documentFileIds = (row: AccountRow): string[] => row.documents.map((d) => d.fileId);

/** `files` : métadonnées des fichiers des images (`FilesService.describe`) */
/**
 * Fiche du compte. `governorates` : gouvernorat de chaque délégation de ramassage, lu par la façade
 * `geo` (la table `pickup_addresses` ne garde que la délégation, décision n° 65).
 */
export function toAccountDto(
  row: AccountRow,
  files: ReadonlyMap<string, FileMeta>,
  governorates: ReadonlyMap<string, string> = new Map(),
  salesRepNames: ReadonlyMap<string, string> = new Map(),
): AccountDto {
  return {
    id: row.id,
    offer: row.offer,
    status: row.status,
    branchId: row.branchId,
    governorateId: row.governorateId,
    delegationId: row.delegationId,
    salesRep: salesRepOf(row, salesRepNames),
    ownerName: row.ownerName,
    businessName: row.businessName,
    legalName: row.legalName,
    address: row.address,
    postalCode: row.postalCode,
    phone1: row.phone1,
    phone2: row.phone2,
    email: row.email,
    fiscalType: row.fiscalType,
    patente: row.patente,
    rne: row.rne,
    cin: row.cin,
    birthDate: row.birthDate ? row.birthDate.toISOString().slice(0, 10) : null,
    clientType: row.clientType,
    productNature: row.productNature,
    billingMode: row.billingMode,
    prepaidBalance: row.prepaidBalance,
    // Millimes : bien en deçà de Number.MAX_SAFE_INTEGER (validé à l'entrée)
    deliveryCostMillimes: Number(row.deliveryCostMillimes),
    returnCostMillimes: Number(row.returnCostMillimes),
    mediumSupplementMillimes: Number(row.mediumSupplementMillimes),
    largeSupplementMillimes: Number(row.largeSupplementMillimes),
    payoutMethod: row.payoutMethod,
    rib: row.rib,
    socialLinks: row.socialLinks as AccountDto['socialLinks'],
    note: row.note,
    pickupAddresses: row.pickupAddresses.map((a) => ({
      id: a.id,
      label: a.label,
      address: a.address,
      delegationId: a.delegationId,
      governorateId: governorates.get(a.delegationId) ?? null,
      version: a.version,
    })),
    documents: row.documents.flatMap((d) => {
      const file = files.get(d.fileId);
      return file
        ? [
            {
              id: d.id,
              kind: d.kind,
              mime: file.mime,
              size: file.size,
              createdAt: d.createdAt.toISOString(),
            },
          ]
        : [];
    }),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    version: row.version,
  };
}

/** Commercial responsable et son nom (`identity`, décision n° 93) */
export function salesRepOf(
  row: AccountRow,
  names: ReadonlyMap<string, string>,
): AccountDto['salesRep'] {
  return row.salesRepId ? { id: row.salesRepId, name: names.get(row.salesRepId) ?? null } : null;
}

export function toAccountSummaryDto(
  row: AccountRow,
  salesRepNames: ReadonlyMap<string, string> = new Map(),
): AccountSummaryDto {
  const { id, offer, status, branchId, ownerName, businessName, phone1, email, version } = row;
  return {
    id,
    offer,
    status,
    branchId,
    salesRep: salesRepOf(row, salesRepNames),
    ownerName,
    businessName,
    phone1,
    email,
    createdAt: row.createdAt.toISOString(),
    version,
  };
}

/** Filtres de la liste ; les comptes supprimés n'y sont jamais (décision n° 67) */
function listWhere(filter: AccountListFilter): Prisma.AccountWhereInput {
  const q = filter.q?.trim();
  const digits = q?.replace(/[\s.()+-]/g, '');
  return {
    AND: [
      { deletedAt: null },
      filter.branchIds ? { branchId: { in: [...filter.branchIds] } } : {},
      filter.branchId ? { branchId: filter.branchId } : {},
      filter.offer ? { offer: filter.offer } : {},
      filter.status ? { status: filter.status } : {},
      filter.salesRepId !== undefined ? { salesRepId: filter.salesRepId } : {},
      q
        ? {
            OR: [
              { businessName: { contains: q, mode: 'insensitive' } },
              { ownerName: { contains: q, mode: 'insensitive' } },
              { email: { contains: q.toLowerCase() } },
              ...(digits ? [{ phone1: { contains: digits } }, { cin: { contains: digits } }] : []),
              ...(filter.salesRepIdsMatchingQ?.length
                ? [{ salesRepId: { in: [...filter.salesRepIdsMatchingQ] } }]
                : []),
            ],
          }
        : {},
    ],
  };
}

/**
 * Accès à la base des comptes clients (DAT §6 « infrastructure »). Toutes les lectures excluent les
 * objets supprimés (décision n° 67).
 */
@Injectable()
export class AccountsRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {}

  private get db() {
    return this.txHost.tx;
  }

  create(
    data: Omit<Prisma.AccountUncheckedCreateInput, 'pickupAddresses'>,
    pickup: PickupAddressData & { createdBy: string },
  ): Promise<AccountRow> {
    return this.db.account.create({
      data: { ...data, pickupAddresses: { create: [pickup] } },
      include: activePickupAddresses,
    });
  }

  find(id: string): Promise<AccountRow | null> {
    return this.db.account.findFirst({
      where: { id, deletedAt: null },
      include: activePickupAddresses,
    });
  }

  /**
   * Page numérotée (décision n° 96) : les plus récents d'abord (id UUID v7, classé dans le temps,
   * unique : l'ordre reste stable d'une page à l'autre).
   */
  list(filter: AccountListFilter, page: AccountPageRequest): Promise<AccountRow[]> {
    return this.db.account.findMany({
      where: listWhere(filter),
      include: activePickupAddresses,
      orderBy: { id: 'desc' },
      ...toSkipTake(page),
    });
  }

  /** Nombre de comptes qui répondent aux mêmes filtres que `list` */
  count(filter: AccountListFilter): Promise<number> {
    return this.db.account.count({ where: listWhere(filter) });
  }

  /** Modification conditionnée par `version` : 0 ligne = modifié entre-temps (409, DAT §8) */
  async update(id: string, version: number, data: Prisma.AccountUncheckedUpdateManyInput) {
    const { count } = await this.db.account.updateMany({
      where: { id, version, deletedAt: null },
      data: { ...data, version: { increment: 1 } },
    });
    if (count === 0) throw Errors.versionConflict();
  }

  /** Remplace les adresses de ramassage du compte (suppression douce des anciennes, décision n° 67) */
  async replacePickupAddresses(
    accountId: string,
    pickup: PickupAddressData & { createdBy: string },
    at: Date,
  ): Promise<void> {
    await this.db.pickupAddress.updateMany({
      where: { accountId, deletedAt: null },
      data: { deletedAt: at, version: { increment: 1 } },
    });
    await this.db.pickupAddress.create({ data: { ...pickup, accountId } });
  }

  /** Suppression douce du compte, de ses adresses, de ses images et de ses boutiques (décision n° 67) */
  async softDelete(id: string, version: number, at: Date): Promise<void> {
    await this.update(id, version, { deletedAt: at });
    await this.db.pickupAddress.updateMany({
      where: { accountId: id, deletedAt: null },
      data: { deletedAt: at, version: { increment: 1 } },
    });
    await this.db.accountDocument.updateMany({
      where: { accountId: id, deletedAt: null },
      data: { deletedAt: at },
    });
    await this.db.subAccount.updateMany({
      where: { accountId: id, deletedAt: null },
      data: { deletedAt: at, version: { increment: 1 } },
    });
  }

  /** Images des pièces légales (décision n° 88) */
  async addDocuments(
    accountId: string,
    documents: readonly { kind: DocumentKind; fileId: string }[],
    createdBy: string,
  ): Promise<void> {
    await this.db.accountDocument.createMany({
      data: documents.map((d) => ({ accountId, kind: d.kind, fileId: d.fileId, createdBy })),
    });
  }

  /** Suppression douce d'une image (décision n° 67) */
  async softDeleteDocument(id: string, at: Date): Promise<void> {
    await this.db.accountDocument.updateMany({
      where: { id, deletedAt: null },
      data: { deletedAt: at },
    });
  }

  /** Comptes clients non supprimés rattachés à une agence (garde de la décision n° 68) */
  countInBranch(branchId: string): Promise<number> {
    return this.db.account.count({ where: { branchId, deletedAt: null } });
  }
}
