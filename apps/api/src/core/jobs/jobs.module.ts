import { BullModule, getQueueToken } from '@nestjs/bullmq';
import { Global, Inject, Logger, Module, type OnModuleInit } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import type { Queue } from 'bullmq';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import { defaultJobOptions, JOBS_PREFIX } from './job-options.js';
import { QUEUES } from './queues.js';

const queueNames = Object.values(QUEUES);

/**
 * Files BullMQ (DAT §9), partagées par l'API et le worker.
 * Ajouter une tâche : `@InjectQueue(QUEUES.x) queue: Queue`, puis `queue.add(...)`.
 * Les traitements (`@Processor`) ne sont déclarés que dans le worker.
 */
@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ENV],
      useFactory: (env: Env) => ({
        // BullMQ ouvre ses propres connexions (une par file et par worker)
        connection: { url: env.REDIS_URL },
        prefix: JOBS_PREFIX,
        defaultJobOptions,
      }),
    }),
    BullModule.registerQueue(...queueNames.map((name) => ({ name }))),
  ],
  exports: [BullModule],
})
export class JobsModule implements OnModuleInit {
  private readonly logger = new Logger('Jobs');

  constructor(@Inject(ModuleRef) private readonly moduleRef: ModuleRef) {}

  onModuleInit(): void {
    for (const name of queueNames) {
      const queue = this.moduleRef.get<Queue>(getQueueToken(name), { strict: false });
      // Code seul : le message peut contenir l'adresse du serveur
      queue.on('error', (error: NodeJS.ErrnoException) =>
        this.logger.warn(`File ${name} : Redis indisponible (${error.code ?? error.name})`),
      );
    }
  }
}
