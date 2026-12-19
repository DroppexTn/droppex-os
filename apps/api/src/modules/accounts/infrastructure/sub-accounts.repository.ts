import { Inject, Injectable } from '@nestjs/common';
import {
  TransactionHost,
  type PrismaTransactionHost,
} from '../../../core/database/transactions.js';
import { Errors } from '../../../core/errors/domain-error.js';
import type { FileMeta } from '../../../core/files/files.service.js';
import type { Prisma, SubAccount } from '../../../generated/prisma/client.js';
import type { SubAccountDto } from '../api/sub-accounts.schemas.js';

export type SubAccountRow = SubAccount;

/** Fichiers des logos d'une liste de boutiques, à lire avant `toSubAccountDto` */
export const logoFileIds = (rows: readonly SubAccountRow[]): string[] =>
  rows.flatMap((row) => (row.logoFileId ? [row.logoFileId] : []));

/** Fiche d'une boutique ; le logo se lit par `GET …/{id}/logo` */
export function toSubAccountDto(
  row: SubAccountRow,
  files: ReadonlyMap<string, FileMeta>,
): SubAccountDto {
  const logo = row.logoFileId ? files.get(row.logoFileId) : undefined;
  return {
    id: row.id,
    accountId: row.accountId,
    businessName: row.businessName,
    logo: logo ? { mime: logo.mime, size: logo.size } : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    version: row.version,
  };
}

/**
 * Accès à la base des sous-comptes (boutiques) d'un compte Pro (DS-04 §10.1). Toutes les lectures
 * excluent les boutiques supprimées (décision n° 67).
 */
@Injectable()
export class SubAccountsRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {}

  private get db() {
    return this.txHost.tx;
  }

  /** Boutiques du compte, les plus anciennes d'abord ; `ids` : seulement celles-là (affectation) */
  listByAccount(accountId: string, ids?: readonly string[]): Promise<SubAccountRow[]> {
    return this.db.subAccount.findMany({
      where: { accountId, deletedAt: null, ...(ids && { id: { in: [...ids] } }) },
      orderBy: { createdAt: 'asc' },
    });
  }

  /**
   * Boutiques nommées, **supprimées comprises** : seule lecture qui ne filtre pas `deletedAt`
   * (décision n° 67), pour réimprimer le bordereau d'un colis dont la boutique a été supprimée
   */
  listByIdsWithDeleted(accountId: string, ids: readonly string[]): Promise<SubAccountRow[]> {
    if (ids.length === 0) return Promise.resolve([]);
    return this.db.subAccount.findMany({ where: { accountId, id: { in: [...ids] } } });
  }

  find(accountId: string, id: string): Promise<SubAccountRow | null> {
    return this.db.subAccount.findFirst({ where: { id, accountId, deletedAt: null } });
  }

  /** Boutique du compte qui porte déjà ce nom, sans tenir compte de la casse (décision n° 104) */
  findByName(accountId: string, businessName: string): Promise<SubAccountRow | null> {
    return this.db.subAccount.findFirst({
      where: {
        accountId,
        deletedAt: null,
        businessName: { equals: businessName, mode: 'insensitive' },
      },
    });
  }

  create(data: Prisma.SubAccountUncheckedCreateInput): Promise<SubAccountRow> {
    return this.db.subAccount.create({ data });
  }

  /** Modification conditionnée par `version` : 0 ligne = modifiée entre-temps (409, DAT §8) */
  async update(
    id: string,
    version: number,
    data: Prisma.SubAccountUncheckedUpdateManyInput,
  ): Promise<void> {
    const { count } = await this.db.subAccount.updateMany({
      where: { id, version, deletedAt: null },
      data: { ...data, version: { increment: 1 } },
    });
    if (count === 0) throw Errors.versionConflict();
  }

  /** Pose le logo d'une boutique qui vient d'être créée (même action, même version) */
  setLogo(id: string, logoFileId: string): Promise<SubAccountRow> {
    return this.db.subAccount.update({ where: { id }, data: { logoFileId } });
  }

  /** Suppression douce (décision n° 67) ; le nom redevient disponible dans le compte */
  softDelete(id: string, version: number, at: Date): Promise<void> {
    return this.update(id, version, { deletedAt: at });
  }

  countByAccount(accountId: string): Promise<number> {
    return this.db.subAccount.count({ where: { accountId, deletedAt: null } });
  }
}
