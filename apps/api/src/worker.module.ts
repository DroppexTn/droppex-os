import { Module } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { CoreModule } from './core/core.module.js';
import { FilesMaintenance } from './core/files/files-maintenance.js';
import { ScheduledProcessor } from './core/jobs/scheduled.processor.js';
import { SchedulerService } from './core/jobs/scheduler.service.js';

/**
 * Processus worker (DAT §6, §9). Les traitements BullMQ (classes `@Processor(QUEUES.x)`)
 * et les tâches programmées (`@ScheduledTask`) se déclarent ici seulement, jamais dans `ApiModule` :
 * l'API ne fait qu'ajouter des tâches.
 */
@Module({
  imports: [CoreModule, DiscoveryModule],
  providers: [SchedulerService, ScheduledProcessor, FilesMaintenance],
})
export class WorkerModule {}
