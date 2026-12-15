import { type DynamicModule, Module, type Provider } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { CoreModule } from './core/core.module.js';
import { FilesMaintenance } from './core/files/files-maintenance.js';
import { QUEUES, type QueueName } from './core/jobs/queues.js';
import { ScheduledProcessor } from './core/jobs/scheduled.processor.js';
import { SchedulerService } from './core/jobs/scheduler.service.js';

/**
 * Traitements du worker, rangés par file (DAT §9). Chaque traitement (`@Processor(QUEUES.x)`)
 * et chaque fournisseur de tâches programmées (`@ScheduledTask`) se déclare ici, sous sa file :
 * un worker ne charge que ceux des files de sa variable `WORKER_QUEUES`.
 * Les tâches programmées vont sous `scheduled` : elles tournent dans le worker critique.
 */
const PROVIDERS_BY_QUEUE: Partial<Record<QueueName, Provider[]>> = {
  [QUEUES.scheduled]: [SchedulerService, ScheduledProcessor, FilesMaintenance],
};

/** Fournisseurs à charger pour les files données (ordre de `QUEUES`, sans doublon). */
export function workerProviders(queues: readonly QueueName[]): Provider[] {
  return Object.values(QUEUES)
    .filter((queue) => queues.includes(queue))
    .flatMap((queue) => PROVIDERS_BY_QUEUE[queue] ?? []);
}

/**
 * Processus worker (DAT §3, §6, §9). Le même code fait le worker critique (`events`, `driver-push`,
 * `scheduled`) et le worker lourd (`documents`, `imports-exports`, `webhooks`, `notifications`) :
 * seule la liste des files change (`WORKER_QUEUES`, toutes par défaut). L'API ne déclare aucun
 * traitement : elle ne fait qu'ajouter des tâches.
 */
@Module({})
export class WorkerModule {
  static register(queues: readonly QueueName[]): DynamicModule {
    return {
      module: WorkerModule,
      imports: [CoreModule, DiscoveryModule],
      providers: workerProviders(queues),
    };
  }
}
