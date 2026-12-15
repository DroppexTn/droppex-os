import { getQueueToken } from '@nestjs/bullmq';
import { Inject, Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { ClsService } from 'nestjs-cls';
import { CLOCK, type Clock } from '../clock/clock.js';
import { TransactionHost, type PrismaTransactionHost } from '../database/transactions.js';
import { QUEUES } from '../jobs/queues.js';
import { EventConsumers } from './event-consumers.js';

/** Nom de la tâche du relais, dans la file `events`. */
export const RELAY_JOB = 'platform.outbox.relay';
/** Nom des tâches de distribution : un événement pour un consommateur. */
export const DISPATCH_JOB = 'platform.event.dispatch';

/** Données d'une tâche de distribution : des identifiants seulement, l'événement est relu en base. */
export interface DispatchJobData {
  eventId: string;
  consumer: string;
  type: string;
}

/**
 * Réglages techniques du relais (pas des valeurs « ex. » des cahiers) : une lecture par seconde,
 * 100 événements par lot, au plus 20 lots par passage pour rendre la main.
 */
const RELAY_EVERY_MS = 1_000;
const BATCH_SIZE = 100;
const MAX_BATCHES = 20;

/** Identifiant de tâche stable : un événement n'est jamais mis deux fois en file pour un consommateur. */
export const dispatchJobId = (consumer: string, eventId: string): string =>
  `${consumer}.${eventId}`;

/**
 * Relais de l'outbox (DAT §9, étape 2), dans le worker critique seulement (file `events`).
 * Planifié par BullMQ (jamais `setInterval`) : une lecture par seconde, quel que soit le nombre de
 * workers. Plusieurs passages simultanés ne publient jamais deux fois : les lignes lues sont
 * verrouillées (`FOR UPDATE SKIP LOCKED`) jusqu'à ce qu'elles soient marquées publiées.
 */
@Injectable()
export class OutboxRelay implements OnApplicationBootstrap {
  constructor(
    @Inject(getQueueToken(QUEUES.events)) private readonly queue: Queue,
    @Inject(EventConsumers) private readonly consumers: EventConsumers,
    @Inject(TransactionHost) private readonly txHost: PrismaTransactionHost,
    @Inject(ClsService) private readonly cls: ClsService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler(
      RELAY_JOB,
      { every: RELAY_EVERY_MS },
      {
        name: RELAY_JOB,
        // Une passe ratée est refaite à la seconde suivante : ni nouvelle tentative ni historique
        opts: { attempts: 1, removeOnComplete: true, removeOnFail: { count: 100 } },
      },
    );
  }

  /** Publie tout ce qui attend ; renvoie le nombre d'événements publiés. */
  async run(): Promise<number> {
    let total = 0;
    for (let batch = 0; batch < MAX_BATCHES; batch += 1) {
      const count = await this.relayBatch();
      total += count;
      if (count < BATCH_SIZE) break;
    }
    return total;
  }

  private relayBatch(): Promise<number> {
    return this.cls.run(() =>
      this.txHost.withTransaction(async () => {
        const rows = await this.txHost.tx.$queryRaw<{ id: string; event_type: string }[]>`
          SELECT id::text, event_type FROM "platform"."outbox"
          WHERE published_at IS NULL
          ORDER BY id
          LIMIT ${BATCH_SIZE}
          FOR UPDATE SKIP LOCKED`;
        if (rows.length === 0) return 0;
        const jobs = rows.flatMap((row) =>
          this.consumers.forType(row.event_type).map((consumer) => ({
            name: DISPATCH_JOB,
            data: { eventId: row.id, consumer, type: row.event_type } satisfies DispatchJobData,
            opts: { jobId: dispatchJobId(consumer, row.id) },
          })),
        );
        // Mis en file avant le commit : si le commit échoue, la passe suivante les remet en file,
        // l'identifiant de tâche et `processed_events` empêchent tout double traitement
        if (jobs.length > 0) await this.queue.addBulk(jobs);
        await this.txHost.tx.outboxEvent.updateMany({
          where: { id: { in: rows.map((row) => row.id) } },
          data: { publishedAt: this.clock.now() },
        });
        return rows.length;
      }),
    );
  }
}
