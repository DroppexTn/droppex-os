import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject } from '@nestjs/common';
import type { Job } from 'bullmq';
import { QUEUES } from './queues.js';
import { SchedulerService } from './scheduler.service.js';

/** Traite la file `scheduled` : chaque job porte le nom (`id`) de sa tâche programmée. */
@Processor(QUEUES.scheduled)
export class ScheduledProcessor extends WorkerHost {
  constructor(@Inject(SchedulerService) private readonly scheduler: SchedulerService) {
    super();
  }

  process(job: Job): Promise<unknown> {
    return this.scheduler.run(job);
  }
}
