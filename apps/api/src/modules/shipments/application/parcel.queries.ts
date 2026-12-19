import { Inject, Injectable } from '@nestjs/common';
import type { Principal } from '../../../core/auth/principal.js';
import type { PageQuery } from '../../../core/http/pagination.js';
import { SettingsService } from '../../../core/settings/settings.service.js';
import { GeoFacade } from '../../geo/public/geo.facade.js';
import type {
  ParcelDto,
  ParcelFormDataDto,
  ParcelListItemDto,
  ParcelListQuery,
  TimelineEntryDto,
} from '../api/parcels.schemas.js';
import { ParcelErrors } from '../domain/parcel-errors.js';
import { parseClientMessage, type SmartPasteResult } from '../domain/smart-paste.js';
import {
  ParcelsRepository,
  toParcelDto,
  toParcelListItemDto,
} from '../infrastructure/parcels.repository.js';
import { MerchantShipperResolver } from './merchant-shipper.js';
import { ShipmentsSettings } from './shipments.settings.js';

/** Coordonnées du dernier colis du compte vers un numéro (DS-03 §4.2, auto-complétion) */
export interface RecipientDto {
  recipientName: string;
  phone2: string | null;
  governorateId: string;
  delegationId: string;
  addressNote: string;
}

/**
 * Lectures des colis du marchand (DS-03 §5, DS-04 §3.1) : toutes passent par le périmètre du
 * compte, et l'affectation d'un membre aux boutiques restreint ce qu'il voit (ligne 9).
 */
@Injectable()
export class ParcelQueries {
  constructor(
    @Inject(ParcelsRepository) private readonly parcels: ParcelsRepository,
    @Inject(MerchantShipperResolver) private readonly shipper: MerchantShipperResolver,
    @Inject(GeoFacade) private readonly geo: GeoFacade,
    @Inject(SettingsService) private readonly settings: SettingsService,
  ) {}

  async list(
    actor: Principal,
    query: ParcelListQuery,
    page: PageQuery,
  ): Promise<{ items: ParcelListItemDto[]; page: number; pageSize: number; total: number }> {
    const { scope } = await this.shipper.resolve(actor);
    const { rows, total } = await this.parcels.list(scope, query, page);
    return {
      items: rows.map(toParcelListItemDto),
      page: page.page,
      pageSize: page.pageSize,
      total,
    };
  }

  async find(actor: Principal, ref: string): Promise<ParcelDto> {
    const { scope } = await this.shipper.resolve(actor);
    const row = await this.parcels.find(scope, ref);
    if (!row) throw ParcelErrors.notFound();
    return toParcelDto(row);
  }

  /** Frise chronologique de la fiche (DS-03 §5.2) : chaque étape, avec date et heure */
  async timeline(actor: Principal, ref: string): Promise<TimelineEntryDto[]> {
    const { scope } = await this.shipper.resolve(actor);
    const row = await this.parcels.find(scope, ref);
    if (!row) throw ParcelErrors.notFound();
    const events = await this.parcels.listEvents(row.id);
    return events.map((event) => ({
      fromState: event.fromState,
      toState: event.toState,
      eventType: event.eventType,
      reason: event.reason,
      occurredAt: event.occurredAt.toISOString(),
    }));
  }

  /** Ce que le formulaire de création doit savoir, en une lecture (coûts, listes, boutiques) */
  async formData(actor: Principal): Promise<ParcelFormDataDto> {
    const { profile, scope } = await this.shipper.resolve(actor);
    const goodsTypes = await this.parcels.listGoodsTypes();
    // Membre affecté (DS-04 §3.1 ligne 9) : seules ses boutiques ; sinon toutes les actives
    const subAccounts =
      scope.assignedSubAccountIds.length > 0
        ? profile.activeSubAccounts.filter((shop) => scope.assignedSubAccountIds.includes(shop.id))
        : profile.activeSubAccounts;
    return {
      offer: profile.offer,
      deliveryCostMillimes: Number(profile.deliveryCostMillimes),
      mediumSupplementMillimes: Number(profile.mediumSupplementMillimes),
      largeSupplementMillimes: Number(profile.largeSupplementMillimes),
      insuranceFeeMillimes: await this.settings.get(ShipmentsSettings.insuranceFeeMillimes),
      goodsTypes: goodsTypes.map((type) => ({
        id: type.id,
        code: type.code,
        nameFr: type.nameFr,
        nameEn: type.nameEn,
        nameAr: type.nameAr,
      })),
      subAccounts: profile.offer === 'PRO' ? subAccounts : [],
    };
  }

  /** Auto-complétion par téléphone (DS-03 §4.2) : colis du compte seulement, pas de Trust Score (AV-11) */
  async recipient(actor: Principal, phone: string): Promise<RecipientDto | null> {
    const { scope } = await this.shipper.resolve(actor);
    const last = await this.parcels.lastForPhone(scope, phone);
    if (!last) return null;
    return {
      recipientName: last.recipientName,
      phone2: last.phone2,
      governorateId: last.governorateId,
      delegationId: last.delegationId,
      addressNote: last.addressNote,
    };
  }

  /** Smart Paste (DS-03 §4.1) : des propositions depuis le texte collé, rien n'est créé */
  async smartPaste(actor: Principal, text: string): Promise<SmartPasteResult> {
    await this.shipper.resolve(actor);
    const referential = await this.geo.referentialNames();
    return parseClientMessage(text, referential);
  }
}
