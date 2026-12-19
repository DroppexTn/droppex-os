import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject } from '@nestjs/common';
import type { Job } from 'bullmq';
import { QUEUES } from '../../../core/jobs/queues.js';
import { LabelBatchRenderer } from './label-batch.renderer.js';

/** Nom de la tâche « préparer le PDF d'un lot de bordereaux » dans la file `documents` */
export const LABEL_RENDER_JOB = 'shipments.labels.render';

/** Essais d'un rendu avant de déclarer le lot en échec (2 s puis 4 s entre eux) ; valeur technique */
export const LABEL_RENDER_ATTEMPTS = 3;

export interface LabelRenderJobData {
  batchId: string;
}

/**
 * File `documents` (DAT §9, worker lourd) : rendu des lots de bordereaux. Concurrence 2 : Chromium
 * est partagé, deux pages à la fois suffisent pour l'objectif de 100 bordereaux en moins de 30 s
 * (DAT §15) sans retarder les autres files. Au dernier essai raté, le lot passe `FAILED` et
 * l'écran est prévenu ; la tâche reste dans la file des échecs.
 */
@Processor(QUEUES.documents, { concurrency: 2 })
export class LabelBatchProcessor extends WorkerHost {
  constructor(@Inject(LabelBatchRenderer) private readonly renderer: LabelBatchRenderer) {
    super();
  }

  async process(job: Job<LabelRenderJobData>): Promise<void> {
    if (job.name !== LABEL_RENDER_JOB) return;
    try {
      await this.renderer.render(job.data.batchId);
    } catch (error) {
      const attempts = job.opts.attempts ?? 1;
      if (job.attemptsMade + 1 >= attempts) await this.renderer.markFailed(job.data.batchId);
      throw error;
    }
  }
}
