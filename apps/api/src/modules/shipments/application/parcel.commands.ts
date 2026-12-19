import { Inject, Injectable } from '@nestjs/common';
import { AuditService } from '../../../core/audit/audit.service.js';
import type { Principal } from '../../../core/auth/principal.js';
import { CLOCK, type Clock } from '../../../core/clock/clock.js';
import { Transactional } from '../../../core/database/transactions.js';
import { EventsService } from '../../../core/events/events.service.js';
import { SettingsService } from '../../../core/settings/settings.service.js';
import { GeoFacade } from '../../geo/public/geo.facade.js';
import type { ShippingProfile } from '../../accounts/public/accounts.facade.js';
import type { ParcelBody, ParcelDto, UpdateParcelBody } from '../api/parcels.schemas.js';
import { ParcelErrors } from '../domain/parcel-errors.js';
import { parcelFees } from '../domain/parcel-fees.js';
import { cartonRef, exchangeRefFor, generateParcelRef } from '../domain/parcel-ref.js';
import { parcelProblems, type ParcelRulesInput } from '../domain/parcel-rules.js';
import { INITIAL_PARCEL_STATE, isDraft } from '../domain/parcel-state-machine.js';
import {
  ParcelsRepository,
  toParcelDto,
  type ParcelRow,
} from '../infrastructure/parcels.repository.js';
import { PARCEL_EVENTS, type ParcelChangedPayload } from '../public/events.js';
import { MerchantShipperResolver, type MerchantShipper } from './merchant-shipper.js';
import { ShipmentsSettings } from './shipments.settings.js';

/** Tirages de référence avant d'abandonner (collisions improbables sur 10^10) */
const REF_ATTEMPTS = 5;

/**
 * Création, modification et suppression d'un brouillon EXCR (DS-03 §4 et §5.1, DS-04 §4 ;
 * décisions n° 110 à 114). Une action = une transaction (règle d'or n° 3) : colis, cartons,
 * échange, ligne de `parcel_events`, audit (traçabilité DS-04 §3.2) et événement d'outbox
 * (règle d'or n° 4) partent ou échouent ensemble.
 */
@Injectable()
export class ParcelCommands {
  constructor(
    @Inject(ParcelsRepository) private readonly parcels: ParcelsRepository,
    @Inject(MerchantShipperResolver) private readonly shipper: MerchantShipperResolver,
    @Inject(GeoFacade) private readonly geo: GeoFacade,
    @Inject(SettingsService) private readonly settings: SettingsService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(EventsService) private readonly events: EventsService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  @Transactional()
  async create(actor: Principal, body: ParcelBody): Promise<ParcelDto> {
    const shipper = await this.shipper.resolve(actor);
    this.shipper.assertActive(shipper);
    await this.check(shipper, body);
    const routing = await this.resolveDestination(body);
    const fees = parcelFees({
      size: body.size,
      insurance: body.insurance,
      costs: shipper.profile,
      insuranceFeeMillimes: BigInt(await this.settings.get(ShipmentsSettings.insuranceFeeMillimes)),
    });
    const now = this.clock.now();
    const row = await this.createWithFreshRef(
      body,
      shipper.profile,
      routing.branchId,
      fees,
      actor,
      now,
    );
    await this.parcels.addEvent({
      parcelId: row.id,
      toState: INITIAL_PARCEL_STATE,
      eventType: 'CREATED',
      occurredAt: now,
      userId: actor.userId,
      data: { service: body.service, cartons: body.cartonsCount },
    });
    // Traçabilité interne du marchand (DS-04 §3.2) : qui a saisi, jamais de donnée du destinataire
    await this.audit.record({
      action: PARCEL_EVENTS.created,
      targetType: 'parcel',
      targetId: row.id,
      after: {
        ref: row.ref,
        accountId: shipper.profile.accountId,
        subAccountId: row.subAccountId,
        service: row.service,
        size: row.sizeDeclared,
        cartons: row.cartonsCount,
      },
    });
    await this.publish(PARCEL_EVENTS.created, shipper.profile, row);
    return toParcelDto(row);
  }

  @Transactional()
  async update(actor: Principal, ref: string, body: UpdateParcelBody): Promise<ParcelDto> {
    const shipper = await this.shipper.resolve(actor);
    this.shipper.assertActive(shipper);
    const current = await this.parcels.find(shipper.scope, ref);
    if (!current) throw ParcelErrors.notFound();
    if (!isDraft(current.state)) throw ParcelErrors.notEditable();
    const merged = this.merge(current, body);
    await this.check(shipper, merged, current);
    const routing = await this.resolveDestination(merged);
    const fees = parcelFees({
      size: merged.size,
      insurance: merged.insurance,
      costs: shipper.profile,
      insuranceFeeMillimes: BigInt(await this.settings.get(ShipmentsSettings.insuranceFeeMillimes)),
    });
    await this.parcels.update(current.id, body.version, {
      recipientName: merged.recipientName,
      phone1: merged.phone1,
      phone2: merged.phone2,
      governorateId: merged.governorateId,
      delegationId: merged.delegationId,
      addressNote: merged.addressNote,
      codMillimes: BigInt(merged.codMillimes),
      deliveryFeeMillimes: fees.deliveryFeeMillimes,
      insurance: merged.insurance,
      insuranceFeeMillimes: fees.insuranceFeeMillimes,
      sizeDeclared: merged.size,
      service: merged.service,
      cartonsCount: merged.cartonsCount,
      goodsTypeId: merged.goodsTypeId,
      remark: merged.remark,
      subAccountId: merged.subAccountId,
      orderId: merged.orderId,
      openingAllowed: merged.openingAllowed,
      fragile: merged.fragile,
      timeSlot: merged.timeSlot,
      destBranchId: routing.branchId,
    });
    if (merged.cartonsCount !== current.cartonsCount) {
      await this.parcels.replaceCartons(current.id, buildCartons(current.ref, merged.cartonsCount));
    }
    await this.syncExchange(current, merged);
    const now = this.clock.now();
    await this.parcels.addEvent({
      parcelId: current.id,
      fromState: current.state,
      toState: current.state,
      eventType: 'UPDATED',
      occurredAt: now,
      userId: actor.userId,
    });
    await this.audit.record({
      action: PARCEL_EVENTS.updated,
      targetType: 'parcel',
      targetId: current.id,
      after: {
        ref: current.ref,
        accountId: shipper.profile.accountId,
        fields: Object.keys(body).filter((key) => key !== 'version'),
      },
    });
    const updated = (await this.parcels.find(shipper.scope, ref))!;
    await this.publish(PARCEL_EVENTS.updated, shipper.profile, updated);
    return toParcelDto(updated);
  }

  /** Suppression douce d'un brouillon (DS-03 §5.1, décision n° 67) */
  @Transactional()
  async delete(actor: Principal, ref: string, version: number): Promise<void> {
    const shipper = await this.shipper.resolve(actor);
    this.shipper.assertActive(shipper);
    const current = await this.parcels.find(shipper.scope, ref);
    if (!current) throw ParcelErrors.notFound();
    if (!isDraft(current.state)) throw ParcelErrors.notEditable();
    const now = this.clock.now();
    await this.parcels.softDelete(current.id, version, now);
    await this.parcels.addEvent({
      parcelId: current.id,
      fromState: current.state,
      toState: current.state,
      eventType: 'DELETED',
      occurredAt: now,
      userId: actor.userId,
    });
    await this.audit.record({
      action: PARCEL_EVENTS.deleted,
      targetType: 'parcel',
      targetId: current.id,
      before: { ref: current.ref, accountId: shipper.profile.accountId },
    });
    await this.publish(PARCEL_EVENTS.deleted, shipper.profile, { ...current, version: null });
  }

  /** Règles pures (domaine) puis références externes (type de marchandise, boutique du compte) */
  private async check(
    shipper: MerchantShipper,
    body: ParcelInput,
    current?: ParcelRow,
  ): Promise<void> {
    const input: ParcelRulesInput = {
      size: body.size,
      service: body.service,
      exchangeDescription: body.exchangeDescription ?? null,
      offer: shipper.profile.offer,
      subAccountId: body.subAccountId ?? null,
      orderId: body.orderId ?? null,
      openingAllowed: body.openingAllowed ?? null,
      fragile: body.fragile,
      timeSlot: body.timeSlot ?? null,
      assignedSubAccountIds: shipper.scope.assignedSubAccountIds,
    };
    const problems = parcelProblems(input);
    if (problems.length > 0) throw ParcelErrors.rules(problems);
    if (body.subAccountId) {
      const known = shipper.profile.activeSubAccounts.some((shop) => shop.id === body.subAccountId);
      if (!known) {
        throw ParcelErrors.rules([{ path: 'subAccountId', code: 'SUB_ACCOUNT_NOT_FOUND' }]);
      }
    }
    if (body.goodsTypeId !== current?.goodsTypeId) {
      if (!(await this.parcels.findGoodsType(body.goodsTypeId))) {
        throw ParcelErrors.goodsTypeNotFound();
      }
    }
  }

  /** Délégation de la liste officielle et du gouvernorat choisi ; agence par son circuit (n° 65) */
  private async resolveDestination(body: {
    delegationId: string;
    governorateId: string;
  }): Promise<{ branchId: string | null }> {
    const routing = await this.geo.resolveDelegation(body.delegationId);
    if (!routing || routing.archived) throw ParcelErrors.delegationNotFound();
    if (routing.governorateId !== body.governorateId) throw ParcelErrors.delegationMismatch();
    // Une délégation sans circuit n'a pas d'agence : colis accepté, routé plus tard (question n° 115)
    return { branchId: routing.branchId };
  }

  private async createWithFreshRef(
    body: ParcelBody,
    profile: ShippingProfile,
    destBranchId: string | null,
    fees: { deliveryFeeMillimes: bigint; insuranceFeeMillimes: bigint | null },
    actor: Principal,
    now: Date,
  ): Promise<ParcelRow> {
    for (let attempt = 0; attempt < REF_ATTEMPTS; attempt++) {
      const ref = generateParcelRef();
      try {
        return await this.parcels.create(
          {
            ref,
            accountId: profile.accountId,
            subAccountId: body.subAccountId ?? null,
            recipientName: body.recipientName,
            phone1: body.phone1,
            phone2: body.phone2 ?? null,
            governorateId: body.governorateId,
            delegationId: body.delegationId,
            addressNote: body.addressNote,
            codMillimes: BigInt(body.codMillimes),
            deliveryFeeMillimes: fees.deliveryFeeMillimes,
            insurance: body.insurance,
            insuranceFeeMillimes: fees.insuranceFeeMillimes,
            sizeDeclared: body.size,
            service: body.service,
            cartonsCount: body.cartonsCount,
            goodsTypeId: body.goodsTypeId,
            remark: body.remark ?? null,
            orderId: body.orderId ?? null,
            openingAllowed: body.openingAllowed ?? null,
            fragile: body.fragile,
            timeSlot: body.timeSlot ?? null,
            state: INITIAL_PARCEL_STATE,
            stateAt: now,
            originBranchId: profile.branchId,
            destBranchId,
            createdBy: actor.userId,
          },
          buildCartons(ref, body.cartonsCount),
          body.service === 'DELIVERY_EXCHANGE'
            ? { ref: exchangeRefFor(ref), description: body.exchangeDescription!.trim() }
            : null,
        );
      } catch (error) {
        if (!isUniqueViolation(error) || attempt === REF_ATTEMPTS - 1) {
          throw isUniqueViolation(error) ? ParcelErrors.refExhausted() : error;
        }
      }
    }
    throw ParcelErrors.refExhausted();
  }

  /** L'échange E… suit le service du brouillon (décision n° 113) */
  private async syncExchange(current: ParcelRow, merged: MergedParcel): Promise<void> {
    const existing = current.exchange[0] ?? null;
    if (merged.service === 'DELIVERY_EXCHANGE') {
      const description = merged.exchangeDescription!.trim();
      if (!existing) {
        await this.parcels.createExchange(current.id, exchangeRefFor(current.ref), description);
      } else if (existing.description !== description) {
        await this.parcels.updateExchangeDescription(existing.id, description);
      }
    } else if (existing) {
      await this.parcels.softDeleteExchange(existing.id, this.clock.now());
    }
  }

  private merge(current: ParcelRow, body: UpdateParcelBody): MergedParcel {
    const currentExchange = current.exchange[0]?.description ?? null;
    return {
      recipientName: body.recipientName ?? current.recipientName,
      phone1: body.phone1 ?? current.phone1,
      phone2: body.phone2 === undefined ? current.phone2 : body.phone2,
      governorateId: body.governorateId ?? current.governorateId,
      delegationId: body.delegationId ?? current.delegationId,
      addressNote: body.addressNote ?? current.addressNote,
      codMillimes: body.codMillimes ?? Number(current.codMillimes),
      size: body.size ?? (current.sizeDeclared as MergedParcel['size']),
      service: body.service ?? current.service,
      exchangeDescription:
        body.exchangeDescription === undefined ? currentExchange : body.exchangeDescription,
      cartonsCount: body.cartonsCount ?? current.cartonsCount,
      goodsTypeId: body.goodsTypeId ?? current.goodsTypeId,
      remark: body.remark === undefined ? current.remark : body.remark,
      insurance: body.insurance ?? current.insurance,
      subAccountId: body.subAccountId === undefined ? current.subAccountId : body.subAccountId,
      orderId: body.orderId === undefined ? current.orderId : body.orderId,
      openingAllowed:
        body.openingAllowed === undefined ? current.openingAllowed : body.openingAllowed,
      fragile: body.fragile ?? current.fragile,
      timeSlot: body.timeSlot === undefined ? current.timeSlot : body.timeSlot,
    };
  }

  /** Événement du colis (DAT §9, règle d'or n° 4), dans la transaction de l'action */
  private async publish(
    type: (typeof PARCEL_EVENTS)[keyof typeof PARCEL_EVENTS],
    profile: ShippingProfile,
    row: {
      id: string;
      ref: string;
      subAccountId: string | null;
      state: string;
      version: number | null;
    },
  ): Promise<void> {
    const payload: ParcelChangedPayload = {
      parcelId: row.id,
      ref: row.ref,
      accountId: profile.accountId,
      subAccountId: row.subAccountId,
      branchId: profile.branchId,
      state: row.state,
    };
    await this.events.publish({
      type,
      aggregate: { type: 'parcel', id: row.id, ref: row.ref, version: row.version },
      scope: { branchId: profile.branchId, accountId: profile.accountId },
      payload,
    });
  }
}

/** Ce que les contrôles lisent, satisfait par le corps de création comme par la fusion du PATCH */
type ParcelInput = {
  size: ParcelBody['size'];
  service: ParcelBody['service'];
  exchangeDescription?: string | null;
  goodsTypeId: string;
  subAccountId?: string | null;
  orderId?: string | null;
  openingAllowed?: boolean | null;
  fragile: boolean;
  timeSlot?: ParcelBody['timeSlot'] | null;
};

type MergedParcel = Omit<
  ParcelBody,
  | 'phone2'
  | 'exchangeDescription'
  | 'remark'
  | 'subAccountId'
  | 'orderId'
  | 'openingAllowed'
  | 'timeSlot'
> & {
  phone2: string | null;
  exchangeDescription: string | null;
  remark: string | null;
  subAccountId: string | null;
  orderId: string | null;
  openingAllowed: boolean | null;
  timeSlot: Exclude<ParcelBody['timeSlot'], undefined> | null;
};

function buildCartons(ref: string, total: number): { index: number; total: number; ref: string }[] {
  return Array.from({ length: total }, (_, i) => ({
    index: i + 1,
    total,
    ref: cartonRef(ref, i + 1, total),
  }));
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === 'P2002'
  );
}
