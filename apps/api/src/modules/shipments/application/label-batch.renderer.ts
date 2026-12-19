import { Inject, Injectable, Logger } from '@nestjs/common';
import { CLOCK, type Clock } from '../../../core/clock/clock.js';
import { Transactional } from '../../../core/database/transactions.js';
import { ChromiumService } from '../../../core/documents/chromium.service.js';
import { EventsService } from '../../../core/events/events.service.js';
import { FilesService } from '../../../core/files/files.service.js';
import { SettingsService } from '../../../core/settings/settings.service.js';
import { AccountsFacade, type LabelProfile } from '../../accounts/public/accounts.facade.js';
import { GeoFacade } from '../../geo/public/geo.facade.js';
import { renderLabelDocument, type LabelParcel } from '../documents/label-template.js';
import { LABEL_FAILURE_CODES } from '../domain/label-errors.js';
import {
  LabelBatchesRepository,
  type LabelBatchRow,
} from '../infrastructure/label-batches.repository.js';
import { ParcelsRepository, type LabelParcelRow } from '../infrastructure/parcels.repository.js';
import { LABEL_BATCH_EVENTS, type LabelBatchPayload } from '../public/events.js';
import { LabelSettings } from './shipments.settings.js';

/** Images acceptées pour un logo inséré dans le bordereau (celles de `core/files`) */
const LOGO_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

/**
 * Préparation du PDF d'un lot de bordereaux (worker lourd, file `documents` ; DAT §4 : un PDF par
 * lot, Chromium réutilisé ; décisions n° 117 à 119). Lit tout, fait le rendu **hors transaction**
 * (plusieurs secondes), puis enregistre le résultat en une transaction : fichier, lot `READY`,
 * colis marqués imprimés et événement `completed`. Rejouable : un lot déjà terminé n'est pas refait.
 */
@Injectable()
export class LabelBatchRenderer {
  private readonly logger = new Logger('Labels');

  constructor(
    @Inject(LabelBatchesRepository) private readonly batches: LabelBatchesRepository,
    @Inject(ParcelsRepository) private readonly parcels: ParcelsRepository,
    @Inject(AccountsFacade) private readonly accounts: AccountsFacade,
    @Inject(GeoFacade) private readonly geo: GeoFacade,
    @Inject(FilesService) private readonly files: FilesService,
    @Inject(SettingsService) private readonly settings: SettingsService,
    @Inject(ChromiumService) private readonly chromium: ChromiumService,
    @Inject(EventsService) private readonly events: EventsService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async render(batchId: string): Promise<void> {
    const batch = await this.batches.findById(batchId);
    if (!batch || batch.status !== 'PENDING') return;
    const rows = await this.parcels.findForLabels(batch.accountId, batch.parcelIds);
    const profile =
      rows.length > 0
        ? await this.accounts.getLabelProfile(
            batch.accountId,
            rows.flatMap((row) => (row.subAccountId ? [row.subAccountId] : [])),
          )
        : null;
    // Colis tous supprimés entre la demande et le rendu, ou compte supprimé
    if (!profile) return this.fail(batch, LABEL_FAILURE_CODES.parcelsGone);

    const parcels = await this.toLabelParcels(rows, profile);
    const html = renderLabelDocument({
      format: batch.format,
      parcels,
      carrier: await this.settings.get(LabelSettings.carrier),
      disclaimer: await this.settings.get(LabelSettings.disclaimer),
    });
    const started = Date.now();
    const pdf = await this.chromium.renderPdf(html, { format: 'A4' });
    // Durée et taille seulement : jamais de donnée du colis dans les journaux
    this.logger.log(
      `Lot ${batch.id} : ${parcels.length} colis, ${pdf.length} octets, ${Date.now() - started} ms`,
    );
    await this.complete(
      batch,
      pdf,
      rows.map((row) => row.id),
    );
  }

  /** Dernier essai en échec (le traitement de la file l'appelle) */
  async markFailed(batchId: string): Promise<void> {
    const batch = await this.batches.findById(batchId);
    if (batch?.status === 'PENDING') await this.fail(batch, LABEL_FAILURE_CODES.renderFailed);
  }

  @Transactional()
  private async complete(batch: LabelBatchRow, pdf: Buffer, parcelIds: string[]): Promise<void> {
    const now = this.clock.now();
    const file = await this.files.storeGenerated({
      buffer: pdf,
      mime: 'application/pdf',
      purpose: 'PARCEL_LABELS',
      createdBy: batch.requestedBy,
      linkedType: 'label_batch',
      linkedId: batch.id,
    });
    if (!(await this.batches.complete(batch.id, { status: 'READY', fileId: file.id, at: now }))) {
      // Terminé entre-temps par une autre tentative : la transaction (fichier compris) est annulée
      throw new Error(`Lot ${batch.id} déjà terminé`);
    }
    await this.parcels.markPrinted(parcelIds, now);
    await this.publishCompleted(batch, 'READY');
  }

  @Transactional()
  private async fail(batch: LabelBatchRow, errorCode: string): Promise<void> {
    if (
      await this.batches.complete(batch.id, { status: 'FAILED', errorCode, at: this.clock.now() })
    ) {
      await this.publishCompleted(batch, 'FAILED');
    }
  }

  private async publishCompleted(batch: LabelBatchRow, status: 'READY' | 'FAILED'): Promise<void> {
    const payload: LabelBatchPayload = {
      batchId: batch.id,
      accountId: batch.accountId,
      requestedBy: batch.requestedBy,
      status,
    };
    await this.events.publish({
      type: LABEL_BATCH_EVENTS.completed,
      aggregate: { type: 'label_batch', id: batch.id, version: 2 },
      scope: { accountId: batch.accountId },
      payload,
    });
  }

  private async toLabelParcels(
    rows: readonly LabelParcelRow[],
    profile: LabelProfile,
  ): Promise<LabelParcel[]> {
    const places = await this.geo.describePlaces([
      ...rows.map((row) => row.delegationId),
      ...(profile.pickupAddress ? [profile.pickupAddress.delegationId] : []),
    ]);
    const branchCodes = await this.geo.branchCodes(
      rows.flatMap((row) => (row.destBranchId ? [row.destBranchId] : [])),
    );
    const logos = await this.readLogos(profile);
    const pickupPlace = profile.pickupAddress
      ? places.get(profile.pickupAddress.delegationId)
      : undefined;
    const pickupAddress = profile.pickupAddress
      ? [profile.pickupAddress.address, pickupPlace?.delegationName, pickupPlace?.governorateName]
          .filter(Boolean)
          .join(', ')
      : '';
    const shops = new Map(profile.shops.map((shop) => [shop.id, shop]));
    const isPro = profile.offer === 'PRO';

    return rows.map((row): LabelParcel => {
      const place = places.get(row.delegationId);
      const shop = row.subAccountId ? shops.get(row.subAccountId) : undefined;
      const exchange = row.exchange[0];
      return {
        ref: row.ref,
        createdAt: row.createdAt,
        codMillimes: row.codMillimes,
        recipientName: row.recipientName,
        phone1: row.phone1,
        phone2: row.phone2,
        governorateName: place?.governorateName ?? '—',
        delegationName: place?.delegationName ?? '—',
        addressNote: row.addressNote,
        size: row.sizeDeclared,
        service: row.service,
        cartonsCount: row.cartonsCount,
        exchange: exchange ? { ref: exchange.ref, description: exchange.description } : null,
        goodsTypeName: row.goodsType.nameFr,
        remark: row.remark,
        // DS-04 §4.1 : champs de l'offre Pro, imprimés pour un compte Pro seulement
        pro: isPro
          ? {
              orderId: row.orderId,
              openingAllowed: row.openingAllowed,
              fragile: row.fragile,
              timeSlot: row.timeSlot,
            }
          : null,
        destBranchCode: row.destBranchId ? (branchCodes.get(row.destBranchId) ?? null) : null,
        shipper: {
          // DS-04 §10 : nom commercial et logo de la boutique sur le bordereau
          name: shop?.businessName ?? profile.businessName,
          logoDataUri: shop ? (logos.get(shop.id) ?? null) : null,
          phone: profile.phone1,
          address: pickupAddress,
        },
      };
    });
  }

  /** Logos des boutiques du lot, en `data:` ; un logo illisible est simplement omis */
  private async readLogos(profile: LabelProfile): Promise<Map<string, string>> {
    const logos = new Map<string, string>();
    for (const shop of profile.shops) {
      if (!shop.logoFileId) continue;
      try {
        const file = await this.files.readBuffer(shop.logoFileId);
        if (LOGO_MIMES.has(file.mime)) {
          logos.set(shop.id, `data:${file.mime};base64,${file.buffer.toString('base64')}`);
        }
      } catch {
        this.logger.warn(`Logo de boutique illisible (${shop.id}) : bordereau sans logo`);
      }
    }
    return logos;
  }
}
