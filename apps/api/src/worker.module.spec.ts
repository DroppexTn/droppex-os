import { describe, expect, it } from 'vitest';
import { EventConsumers } from './core/events/event-consumers.js';
import { EventDispatcher } from './core/events/event-dispatcher.js';
import { EventsProcessor } from './core/events/events.processor.js';
import { OutboxRelay } from './core/events/outbox-relay.js';
import { FilesMaintenance } from './core/files/files-maintenance.js';
import { IdempotencyMaintenance } from './core/idempotency/idempotency-maintenance.js';
import { QUEUES } from './core/jobs/queues.js';
import { ScheduledProcessor } from './core/jobs/scheduled.processor.js';
import { SchedulerService } from './core/jobs/scheduler.service.js';
import { AccountsEventsModule } from './modules/accounts/accounts-events.module.js';
import { ShipmentsDocumentsModule } from './modules/shipments/shipments-documents.module.js';
import { workerImports, workerProviders } from './worker.module.js';

/** Files des deux workers de la pré-production et de la production (DAT §9, §16). */
const CRITICAL = [QUEUES.events, QUEUES.driverPush, QUEUES.scheduled];
const HEAVY = [QUEUES.documents, QUEUES.importsExports, QUEUES.webhooks, QUEUES.notifications];

describe('WorkerModule : traitements chargés selon WORKER_QUEUES (DAT §9)', () => {
  it("le worker critique porte le relais de l'outbox, les consommateurs et les tâches programmées", () => {
    expect(workerProviders(CRITICAL)).toEqual([
      EventConsumers,
      OutboxRelay,
      EventDispatcher,
      EventsProcessor,
      SchedulerService,
      ScheduledProcessor,
      FilesMaintenance,
      IdempotencyMaintenance,
    ]);
  });

  it('le worker lourd ne porte aucune tâche programmée', () => {
    const providers = workerProviders(HEAVY);
    expect(providers).not.toContain(ScheduledProcessor);
    expect(providers).not.toContain(SchedulerService);
    expect(providers).not.toContain(OutboxRelay);
    expect(workerImports(HEAVY)).not.toContain(AccountsEventsModule);
  });

  it('DAT §4 : le rendu des PDF (Chromium) ne se charge que dans le worker lourd', () => {
    expect(workerImports(HEAVY)).toEqual([ShipmentsDocumentsModule]);
    expect(workerImports(CRITICAL)).not.toContain(ShipmentsDocumentsModule);
  });

  it("les consommateurs d'événements des modules suivent la file events", () => {
    expect(workerImports(CRITICAL)).toContain(AccountsEventsModule);
  });

  it('les deux workers ensemble couvrent toutes les files, sans doublon', () => {
    const all = workerProviders(Object.values(QUEUES));
    expect(all).toEqual([...workerProviders(CRITICAL), ...workerProviders(HEAVY)]);
    expect(new Set(all).size).toBe(all.length);
    expect([...CRITICAL, ...HEAVY].sort()).toEqual(Object.values(QUEUES).sort());
  });
});
