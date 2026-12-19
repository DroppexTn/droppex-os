import { Module } from '@nestjs/common';
import { DocumentsModule } from '../../core/documents/documents.module.js';
import { AccountsModule } from '../accounts/public/accounts-public.module.js';
import { GeoModule } from '../geo/public/geo-public.module.js';
import { LabelBatchProcessor } from './application/label-batch.processor.js';
import { LabelBatchRenderer } from './application/label-batch.renderer.js';
import { LabelBatchesRepository } from './infrastructure/label-batches.repository.js';
import { ParcelsRepository } from './infrastructure/parcels.repository.js';

/**
 * Documents du module (DAT §4, §9) : rendu des lots de bordereaux, chargé dans le worker lourd
 * (file `documents`) et jamais dans l'API. Seul module à charger Chromium.
 */
@Module({
  imports: [AccountsModule, GeoModule, DocumentsModule],
  providers: [LabelBatchProcessor, LabelBatchRenderer, LabelBatchesRepository, ParcelsRepository],
})
export class ShipmentsDocumentsModule {}
