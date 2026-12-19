import { Inject, Injectable } from '@nestjs/common';
import {
  TransactionHost,
  type PrismaTransactionHost,
} from '../../../core/database/transactions.js';
import type { LabelBatch, Prisma } from '../../../generated/prisma/client.js';
import type { LabelBatchDto } from '../api/labels.schemas.js';
import { pageCount } from '../domain/label-sheets.js';

export type LabelBatchRow = LabelBatch;

export function toLabelBatchDto(row: LabelBatchRow): LabelBatchDto {
  return {
    id: row.id,
    status: row.status,
    format: row.format,
    parcelCount: row.parcelIds.length,
    labelCount: row.labelCount,
    pageCount: pageCount(row.labelCount, row.format),
    errorCode: row.errorCode,
    createdAt: row.createdAt.toISOString(),
    completedAt: row.completedAt?.toISOString() ?? null,
  };
}

/**
 * Lots de bordereaux (`shipments.label_batches`, décision n° 117). Lignes techniques de suivi d'une
 * tâche : jamais modifiées après leur fin (`READY` ou `FAILED`), jamais supprimées.
 */
@Injectable()
export class LabelBatchesRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {}

  private get db() {
    return this.txHost.tx;
  }

  create(data: Prisma.LabelBatchUncheckedCreateInput): Promise<LabelBatchRow> {
    return this.db.labelBatch.create({ data });
  }

  /** Lot demandé par cet utilisateur, dans ce compte (le PDF peut porter des colis d'autres boutiques) */
  findForRequester(accountId: string, requestedBy: string, id: string) {
    return this.db.labelBatch.findFirst({ where: { id, accountId, requestedBy } });
  }

  findById(id: string): Promise<LabelBatchRow | null> {
    return this.db.labelBatch.findUnique({ where: { id } });
  }

  /** Fin d'un lot encore en attente ; `false` s'il était déjà terminé (tâche rejouée) */
  async complete(
    id: string,
    data:
      | { status: 'READY'; fileId: string; at: Date }
      | { status: 'FAILED'; errorCode: string; at: Date },
  ): Promise<boolean> {
    const { count } = await this.db.labelBatch.updateMany({
      where: { id, status: 'PENDING' },
      data:
        data.status === 'READY'
          ? { status: 'READY', fileId: data.fileId, completedAt: data.at }
          : { status: 'FAILED', errorCode: data.errorCode, completedAt: data.at },
    });
    return count === 1;
  }
}
