import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { QUEUES } from '../jobs/queues.js';
import { EventDispatcher } from './event-dispatcher.js';
import { type DispatchJobData, OutboxRelay, RELAY_JOB } from './outbox-relay.js';

/**
 * File `events` (DAT §9, priorité haute, worker critique) : passages du relais de l'outbox et
 * distribution de chaque événement à chaque consommateur abonné.
 */
@Processor(QUEUES.events, { concurrency: 10 })
export class EventsProcessor extends WorkerHost {
  private readonly logger = new Logger('Events');

  constructor(
    @Inject(OutboxRelay) private readonly relay: OutboxRelay,
    @Inject(EventDispatcher) private readonly dispatcher: EventDispatcher,
  ) {
    super();
  }

  process(job: Job): Promise<unknown> {
    if (job.name === RELAY_JOB) return this.relay.run();
    return this.dispatcher.dispatch(job.data as DispatchJobData);
  }

  /** Dernière tentative ratée : la tâche reste dans la file des échecs (DAT §9, étape 4). */
  @OnWorkerEvent('failed')
  onFailed(job: Job | undefined, error: Error): void {
    if (!job || job.name === RELAY_JOB) {
      this.logger.warn(`Relais de l'outbox en échec : ${error.message}`);
      return;
    }
    if (job.attemptsMade < (job.opts.attempts ?? 1)) return;
    const { consumer, eventId, type } = job.data as DispatchJobData;
    // Identifiants seulement : ni contenu de l'événement ni donnée personnelle
    this.logger.error(
      `Événement non traité après ${job.attemptsMade} tentatives : ${type} ${eventId} (${consumer}) : ${error.message}`,
    );
  }
}
