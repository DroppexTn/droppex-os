import { Inject, Injectable } from '@nestjs/common';
import { OnEvent, type PublishedEvent } from '../../../core/events/event.js';
import { RealtimePublisher } from '../../../core/realtime/realtime-publisher.service.js';
import { rooms } from '../../../core/realtime/rooms.js';
import { PARCEL_EVENTS, type ParcelChangedPayload } from '../public/events.js';

/** Message temps réel envoyé aux écrans du compte pour tout changement d'un colis. */
export const PARCEL_CHANGED_MESSAGE = 'shipments.parcel.changed';

/**
 * Prévient les écrans du portail qu'un colis du compte a changé (DAT §9) : salle `account:{id}`
 * (le marchand et son équipe). Message court `{ id, ref, accountId, version }` (version absente :
 * colis supprimé) ; l'écran recharge par l'API, qui revérifie droits et affectation (DS-04 §3.1
 * ligne 9). Les salles d'agence viendront avec les écrans du personnel (lot 2 et suivants).
 */
@Injectable()
export class ShipmentsRealtimeConsumer {
  constructor(@Inject(RealtimePublisher) private readonly realtime: RealtimePublisher) {}

  @OnEvent({ consumer: 'shipments.realtime', events: Object.values(PARCEL_EVENTS) })
  async onParcelChanged(event: PublishedEvent): Promise<void> {
    const payload = event.payload as ParcelChangedPayload;
    this.realtime.emit(rooms.account(payload.accountId), PARCEL_CHANGED_MESSAGE, {
      id: payload.parcelId,
      ref: payload.ref,
      accountId: payload.accountId,
      version: event.aggregate.version,
    });
  }
}
