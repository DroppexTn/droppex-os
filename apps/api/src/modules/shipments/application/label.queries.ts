import type { Readable } from 'node:stream';
import { Inject, Injectable } from '@nestjs/common';
import type { Principal } from '../../../core/auth/principal.js';
import { FilesService } from '../../../core/files/files.service.js';
import type { LabelBatchDto } from '../api/labels.schemas.js';
import { LabelErrors } from '../domain/label-errors.js';
import {
  LabelBatchesRepository,
  toLabelBatchDto,
  type LabelBatchRow,
} from '../infrastructure/label-batches.repository.js';
import { MerchantShipperResolver } from './merchant-shipper.js';

/**
 * Suivi d'un lot de bordereaux et lecture de son PDF. Un lot n'est lu que par **celui qui l'a
 * demandé** : il peut porter des colis de boutiques qu'un autre membre ne voit pas (DS-04 §3.1
 * ligne 9). Autrement : `404 LABEL_BATCH_NOT_FOUND`.
 */
@Injectable()
export class LabelQueries {
  constructor(
    @Inject(LabelBatchesRepository) private readonly batches: LabelBatchesRepository,
    @Inject(MerchantShipperResolver) private readonly shipper: MerchantShipperResolver,
    @Inject(FilesService) private readonly files: FilesService,
  ) {}

  async find(actor: Principal, id: string): Promise<LabelBatchDto> {
    return toLabelBatchDto(await this.own(actor, id));
  }

  async pdf(
    actor: Principal,
    id: string,
  ): Promise<{ stream: Readable; size: number; createdAt: Date }> {
    const batch = await this.own(actor, id);
    if (batch.status !== 'READY' || !batch.fileId) throw LabelErrors.batchNotReady();
    const file = await this.files.open(batch.fileId);
    return { stream: file.stream, size: file.size, createdAt: batch.createdAt };
  }

  private async own(actor: Principal, id: string): Promise<LabelBatchRow> {
    const shipper = await this.shipper.resolve(actor);
    const batch = await this.batches.findForRequester(shipper.profile.accountId, actor.userId, id);
    if (!batch) throw LabelErrors.batchNotFound();
    return batch;
  }
}
