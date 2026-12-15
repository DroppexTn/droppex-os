import { describe, expect, it } from 'vitest';
import { FilesMaintenance } from './core/files/files-maintenance.js';
import { QUEUES } from './core/jobs/queues.js';
import { ScheduledProcessor } from './core/jobs/scheduled.processor.js';
import { SchedulerService } from './core/jobs/scheduler.service.js';
import { workerProviders } from './worker.module.js';

/** Files des deux workers de la pré-production et de la production (DAT §9, §16). */
const CRITICAL = [QUEUES.events, QUEUES.driverPush, QUEUES.scheduled];
const HEAVY = [QUEUES.documents, QUEUES.importsExports, QUEUES.webhooks, QUEUES.notifications];

describe('WorkerModule : traitements chargés selon WORKER_QUEUES (DAT §9)', () => {
  it('le worker critique porte les tâches programmées', () => {
    expect(workerProviders(CRITICAL)).toEqual([
      SchedulerService,
      ScheduledProcessor,
      FilesMaintenance,
    ]);
  });

  it('le worker lourd ne porte aucune tâche programmée', () => {
    const providers = workerProviders(HEAVY);
    expect(providers).not.toContain(ScheduledProcessor);
    expect(providers).not.toContain(SchedulerService);
  });

  it('les deux workers ensemble couvrent toutes les files, sans doublon', () => {
    const all = workerProviders(Object.values(QUEUES));
    expect(all).toEqual([...workerProviders(CRITICAL), ...workerProviders(HEAVY)]);
    expect(new Set(all).size).toBe(all.length);
    expect([...CRITICAL, ...HEAVY].sort()).toEqual(Object.values(QUEUES).sort());
  });
});
