import { Module } from '@nestjs/common';
import { CoreModule } from './core/core.module.js';

/**
 * Processus worker (DAT §6, §9). Les traitements BullMQ (classes `@Processor(QUEUES.x)`)
 * se déclarent ici seulement, jamais dans `ApiModule` : l'API ne fait qu'ajouter des tâches.
 */
@Module({ imports: [CoreModule] })
export class WorkerModule {}
