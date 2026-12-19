import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { OnEvent, type PublishedEvent } from '../../../core/events/event.js';
import { QUEUES } from '../../../core/jobs/queues.js';
import { RealtimePublisher } from '../../../core/realtime/realtime-publisher.service.js';
import { rooms } from '../../../core/realtime/rooms.js';
import { LABEL_BATCH_EVENTS, type LabelBatchPayload } from '../public/events.js';
import {
  LABEL_RENDER_ATTEMPTS,
  LABEL_RENDER_JOB,
  type LabelRenderJobData,
} from './label-batch.processor.js';

/** Message temps réel : un lot de bordereaux est prêt ou en échec */
export const LABELS_COMPLETED_MESSAGE = 'shipments.labels.completed';

/**
 * Réactions aux lots de bordereaux (worker critique, DAT §9) :
 * - `requested` → tâche de rendu dans la file `documents` (worker lourd). Identifiant de tâche =
 *   identifiant du lot : un événement relayé deux fois ne lance pas deux rendus.
 * - `completed` → message à la salle du compte `account:{id}` : la fenêtre d'impression du demandeur
 *   (qui reconnaît son lot) et les listes de colis (pastille « Imprimé », décision n° 119) relisent
 *   l'API. Identifiants et état seulement.
 */
@Injectable()
export class LabelBatchConsumer {
  constructor(
    @InjectQueue(QUEUES.documents) private readonly documents: Queue<LabelRenderJobData>,
    @Inject(RealtimePublisher) private readonly realtime: RealtimePublisher,
  ) {}

  @OnEvent({ consumer: 'shipments.labels.queue', events: [LABEL_BATCH_EVENTS.requested] })
  async onRequested(event: PublishedEvent): Promise<void> {
    const payload = event.payload as LabelBatchPayload;
    await this.documents.add(
      LABEL_RENDER_JOB,
      { batchId: payload.batchId },
      {
        jobId: `labels.${payload.batchId}`,
        attempts: LABEL_RENDER_ATTEMPTS,
        backoff: { type: 'exponential', delay: 2_000 },
      },
    );
  }

  @OnEvent({ consumer: 'shipments.labels.realtime', events: [LABEL_BATCH_EVENTS.completed] })
  async onCompleted(event: PublishedEvent): Promise<void> {
    const payload = event.payload as LabelBatchPayload;
    this.realtime.emit(rooms.account(payload.accountId), LABELS_COMPLETED_MESSAGE, {
      id: payload.batchId,
      status: payload.status,
      accountId: payload.accountId,
    });
  }
}
