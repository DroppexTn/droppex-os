import { type DynamicModule, Module, type Provider, type Type } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { CoreModule } from './core/core.module.js';
import { EventConsumers } from './core/events/event-consumers.js';
import { EventDispatcher } from './core/events/event-dispatcher.js';
import { EventsProcessor } from './core/events/events.processor.js';
import { OutboxRelay } from './core/events/outbox-relay.js';
import { IdempotencyMaintenance } from './core/idempotency/idempotency-maintenance.js';
import { FilesMaintenance } from './core/files/files-maintenance.js';
import { QUEUES, type QueueName } from './core/jobs/queues.js';
import { ScheduledProcessor } from './core/jobs/scheduled.processor.js';
import { SchedulerService } from './core/jobs/scheduler.service.js';
import { AccountsEventsModule } from './modules/accounts/accounts-events.module.js';
import { IdentityEventsModule } from './modules/identity/identity-events.module.js';
import { ShipmentsDocumentsModule } from './modules/shipments/shipments-documents.module.js';
import { ShipmentsEventsModule } from './modules/shipments/shipments-events.module.js';

/**
 * Traitements du worker, rangés par file (DAT §9). Chaque traitement (`@Processor(QUEUES.x)`)
 * et chaque fournisseur de tâches programmées (`@ScheduledTask`) se déclare ici, sous sa file :
 * un worker ne charge que ceux des files de sa variable `WORKER_QUEUES`.
 * Les tâches programmées vont sous `scheduled` : elles tournent dans le worker critique.
 */
const PROVIDERS_BY_QUEUE: Partial<Record<QueueName, Provider[]>> = {
  // Relais de l'outbox et distribution des événements (DAT §6 : worker critique seulement)
  [QUEUES.events]: [EventConsumers, OutboxRelay, EventDispatcher, EventsProcessor],
  [QUEUES.scheduled]: [
    SchedulerService,
    ScheduledProcessor,
    FilesMaintenance,
    IdempotencyMaintenance,
  ],
};

/**
 * Consommateurs d'événements des modules (`@OnEvent`), un module léger par module métier
 * (`<module>-events.module.ts`), chargés avec la file `events`.
 */
const EVENT_CONSUMER_MODULES: Type[] = [
  AccountsEventsModule,
  IdentityEventsModule,
  ShipmentsEventsModule,
];

/**
 * Modules de traitement rangés par file (DAT §9) : ceux qui portent un `@Processor` et ses
 * dépendances métier. `documents` : rendu des PDF par Chromium (worker lourd seulement).
 */
const MODULES_BY_QUEUE: Partial<Record<QueueName, Type[]>> = {
  [QUEUES.events]: EVENT_CONSUMER_MODULES,
  [QUEUES.documents]: [ShipmentsDocumentsModule],
};

/** Modules à importer pour les files données (ordre de `QUEUES`, sans doublon). */
export function workerImports(queues: readonly QueueName[]): Type[] {
  return [
    ...new Set(
      Object.values(QUEUES)
        .filter((queue) => queues.includes(queue))
        .flatMap((queue) => MODULES_BY_QUEUE[queue] ?? []),
    ),
  ];
}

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
      imports: [CoreModule, DiscoveryModule, ...workerImports(queues)],
      providers: workerProviders(queues),
    };
  }
}
