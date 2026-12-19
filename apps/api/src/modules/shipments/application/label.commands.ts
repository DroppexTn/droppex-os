import { Inject, Injectable } from '@nestjs/common';
import { AuditService } from '../../../core/audit/audit.service.js';
import type { Principal } from '../../../core/auth/principal.js';
import { Transactional } from '../../../core/database/transactions.js';
import { EventsService } from '../../../core/events/events.service.js';
import { SettingsService } from '../../../core/settings/settings.service.js';
import type { LabelBatchBody, LabelBatchDto } from '../api/labels.schemas.js';
import { LabelErrors } from '../domain/label-errors.js';
import { labelCount } from '../domain/label-sheets.js';
import {
  LabelBatchesRepository,
  toLabelBatchDto,
} from '../infrastructure/label-batches.repository.js';
import { ParcelsRepository } from '../infrastructure/parcels.repository.js';
import { LABEL_BATCH_EVENTS, type LabelBatchPayload } from '../public/events.js';
import { MerchantShipperResolver } from './merchant-shipper.js';
import { LabelSettings } from './shipments.settings.js';

/**
 * Demande d'un lot de bordereaux (DS-03 §4.2 « Enregistrer & Imprimer », §5.1 « Imprimer les
 * Bordereaux sélectionnés » ; DS-04 §5 ; DAT §8 `POST /labels` → tâche ; décisions n° 117 à 120).
 * Une transaction : le lot `PENDING`, l'audit (traçabilité de l'impression, DS-04 §3.2) et
 * l'événement qui fera préparer le PDF par le worker lourd (règle d'or n° 4).
 */
@Injectable()
export class LabelCommands {
  constructor(
    @Inject(ParcelsRepository) private readonly parcels: ParcelsRepository,
    @Inject(LabelBatchesRepository) private readonly batches: LabelBatchesRepository,
    @Inject(MerchantShipperResolver) private readonly shipper: MerchantShipperResolver,
    @Inject(SettingsService) private readonly settings: SettingsService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(EventsService) private readonly events: EventsService,
  ) {}

  @Transactional()
  async request(actor: Principal, body: LabelBatchBody): Promise<LabelBatchDto> {
    const shipper = await this.shipper.resolve(actor);
    // Décision n° 110 : un compte désactivé lit encore mais n'expédie plus
    this.shipper.assertActive(shipper);
    const ids = [...new Set(body.parcelIds)];
    const max = await this.settings.get(LabelSettings.maxParcelsPerBatch);
    if (ids.length > max) throw LabelErrors.batchTooLarge(max);

    const found = await this.parcels.findForLabelRequest(shipper.scope, ids);
    const byId = new Map(found.map((parcel) => [parcel.id, parcel]));
    const missing = body.parcelIds.flatMap((id, i) => (byId.has(id) ? [] : [i]));
    if (missing.length > 0) throw LabelErrors.parcelsNotFound(missing);
    const ordered = ids.map((id) => byId.get(id)!);

    const batch = await this.batches.create({
      accountId: shipper.profile.accountId,
      requestedBy: actor.userId,
      format: body.format,
      parcelIds: ids,
      labelCount: labelCount(ordered),
    });
    // DS-04 §3.2 : qui a imprimé quoi ; références seulement, jamais le destinataire
    await this.audit.record({
      action: 'shipments.labels.requested',
      targetType: 'label_batch',
      targetId: batch.id,
      after: {
        accountId: shipper.profile.accountId,
        format: body.format,
        refs: ordered.map((parcel) => parcel.ref),
        labelCount: batch.labelCount,
      },
    });
    const payload: LabelBatchPayload = {
      batchId: batch.id,
      accountId: batch.accountId,
      requestedBy: batch.requestedBy,
      status: 'PENDING',
    };
    await this.events.publish({
      type: LABEL_BATCH_EVENTS.requested,
      aggregate: { type: 'label_batch', id: batch.id, version: 1 },
      scope: { branchId: shipper.profile.branchId, accountId: batch.accountId },
      payload,
    });
    return toLabelBatchDto(batch);
  }
}
