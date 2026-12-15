import { Inject, Injectable } from '@nestjs/common';
import { OnEvent, type PublishedEvent } from '../../../core/events/event.js';
import { RealtimePublisher } from '../../../core/realtime/realtime-publisher.service.js';
import { rooms } from '../../../core/realtime/rooms.js';
import { ACCOUNT_EVENTS, type AccountChangedPayload } from '../public/events.js';

/** Message temps réel envoyé aux écrans pour tout changement d'un compte client. */
export const ACCOUNT_CHANGED_MESSAGE = 'accounts.account.changed';

/**
 * Prévient les écrans qu'un compte client a changé (DAT §9) : salles de son agence et de son
 * commercial responsable, et des anciens s'ils viennent de changer. Message court
 * `{ id, version }` (version absente : compte supprimé) ; l'écran recharge par l'API, qui
 * revérifie les droits et le portefeuille (décision n° 93).
 */
@Injectable()
export class AccountsRealtimeConsumer {
  constructor(@Inject(RealtimePublisher) private readonly realtime: RealtimePublisher) {}

  @OnEvent({ consumer: 'accounts.realtime', events: Object.values(ACCOUNT_EVENTS) })
  async onAccountChanged(event: PublishedEvent): Promise<void> {
    const payload = event.payload as AccountChangedPayload;
    this.realtime.emit(accountRooms(payload), ACCOUNT_CHANGED_MESSAGE, {
      id: payload.accountId,
      version: event.aggregate.version,
    });
  }
}

/** Salles prévenues : agence et commercial, actuels et précédents, sans doublon. */
export function accountRooms(payload: AccountChangedPayload): string[] {
  const owners = [payload, ...(payload.previous ? [payload.previous] : [])];
  return [
    ...new Set(
      owners.flatMap((owner) => [
        rooms.branch(owner.branchId),
        ...(owner.salesRepId ? [rooms.user(owner.salesRepId)] : []),
      ]),
    ),
  ];
}
