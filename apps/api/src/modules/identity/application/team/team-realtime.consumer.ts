import { Inject, Injectable } from '@nestjs/common';
import { OnEvent, type PublishedEvent } from '../../../../core/events/event.js';
import { RealtimePublisher } from '../../../../core/realtime/realtime-publisher.service.js';
import { rooms } from '../../../../core/realtime/rooms.js';
import { TEAM_EVENTS, type TeamMemberChangedPayload } from '../../public/events.js';

/** Message temps réel envoyé pour tout changement d'un membre de l'équipe d'un compte (décision n° 106). */
export const TEAM_MEMBER_CHANGED_MESSAGE = 'identity.team_member.changed';

/**
 * Prévient les écrans du compte client (DAT §9, salle `account:{id}` : le gérant et son équipe sur le
 * portail) qu'un membre a changé. Message court `{ id, accountId, version }` (version absente :
 * membre retiré) ; l'écran recharge par l'API, qui revérifie les droits.
 */
@Injectable()
export class TeamRealtimeConsumer {
  constructor(@Inject(RealtimePublisher) private readonly realtime: RealtimePublisher) {}

  @OnEvent({ consumer: 'identity.team.realtime', events: Object.values(TEAM_EVENTS) })
  async onTeamMemberChanged(event: PublishedEvent): Promise<void> {
    const payload = event.payload as TeamMemberChangedPayload;
    this.realtime.emit([rooms.account(payload.accountId)], TEAM_MEMBER_CHANGED_MESSAGE, {
      id: payload.userId,
      accountId: payload.accountId,
      version: event.aggregate.version,
    });
  }
}
