import { Inject, Injectable } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import type { OutboxEvent } from '../../generated/prisma/client.js';
import { TransactionHost, type PrismaTransactionHost } from '../database/transactions.js';
import { CONTEXT_KEYS } from '../request-context/request-context.js';
import type { PublishedEvent } from './event.js';
import { EventConsumers } from './event-consumers.js';
import type { DispatchJobData } from './outbox-relay.js';

/**
 * Distribution d'un événement à un consommateur (DAT §9, étape 3), dans une transaction qui
 * enregistre aussi `(consommateur, événement)` dans `processed_events` : un événement reçu deux
 * fois n'est traité qu'une fois. Si le consommateur échoue, rien n'est enregistré et BullMQ
 * recommence avec un délai croissant, puis garde la tâche dans la file des échecs.
 */
@Injectable()
export class EventDispatcher {
  constructor(
    @Inject(EventConsumers) private readonly consumers: EventConsumers,
    @Inject(TransactionHost) private readonly txHost: PrismaTransactionHost,
    @Inject(ClsService) private readonly cls: ClsService,
  ) {}

  /** Renvoie `false` si l'événement avait déjà été traité par ce consommateur. */
  dispatch({ eventId, consumer }: DispatchJobData): Promise<boolean> {
    const handler = this.consumers.handler(consumer);
    // Consommateur retiré ou renommé : la tâche échoue et reste visible dans la file des échecs
    if (!handler) throw new Error(`Consommateur d'événements inconnu : ${consumer}`);
    return this.cls.run(() =>
      this.txHost.withTransaction(async () => {
        const { count } = await this.txHost.tx.processedEvent.createMany({
          data: [{ consumer, eventId }],
          skipDuplicates: true,
        });
        if (count === 0) return false;
        const row = await this.txHost.tx.outboxEvent.findUnique({ where: { id: eventId } });
        if (!row) throw new Error(`Événement introuvable : ${eventId}`);
        // Les événements publiés par le consommateur gardent la corrélation de l'action d'origine
        if (row.correlationId) this.cls.set(CONTEXT_KEYS.correlationId, row.correlationId);
        await handler(toPublishedEvent(row));
        return true;
      }),
    );
  }
}

export function toPublishedEvent(row: OutboxEvent): PublishedEvent {
  return {
    id: row.id,
    type: row.eventType,
    version: row.eventVersion,
    occurredAt: row.occurredAt,
    aggregate: {
      type: row.aggregateType,
      id: row.aggregateId,
      ref: row.aggregateRef,
      version: row.aggregateVersion,
    },
    scope: { branchId: row.branchId, accountId: row.accountId, officeId: row.officeId },
    actorUserId: row.actorUserId,
    correlationId: row.correlationId,
    payload: row.payload,
  };
}
