import { getQueueToken } from '@nestjs/bullmq';
import { DiscoveryModule } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import { QUEUES } from './queues.js';
import { ScheduledTask, type ScheduledTaskOptions } from './scheduled-task.decorator.js';
import { SchedulerService } from './scheduler.service.js';

/** Applique `@ScheduledTask` sans la syntaxe des décorateurs (non transformée par Vitest). */
function decorate(target: object, method: string, options: ScheduledTaskOptions): void {
  const descriptor = Object.getOwnPropertyDescriptor(target, method)!;
  ScheduledTask(options)(target, method, descriptor);
}

class NightlyTasks {
  calls = 0;
  async purge(): Promise<string> {
    this.calls += 1;
    return 'purged';
  }
  async notATask(): Promise<void> {}
}
decorate(NightlyTasks.prototype, 'purge', { id: 'test.purge.run', pattern: '0 2 * * *' });

class FrequentTasks {
  async poll(): Promise<void> {}
}
decorate(FrequentTasks.prototype, 'poll', { id: 'test.poll.run', every: 600_000 });

class DuplicateTasks {
  async other(): Promise<void> {}
}
decorate(DuplicateTasks.prototype, 'other', { id: 'test.purge.run', pattern: '0 3 * * *' });

function fakeQueue(existing: string[] = []) {
  return {
    upsertJobScheduler: vi.fn(async () => undefined),
    getJobSchedulers: vi.fn(async () => existing.map((key) => ({ key }))),
    removeJobScheduler: vi.fn(async () => true),
  };
}

async function createScheduler(providers: (new () => object)[], queue = fakeQueue()) {
  const moduleRef = await Test.createTestingModule({
    imports: [DiscoveryModule],
    providers: [
      SchedulerService,
      { provide: getQueueToken(QUEUES.scheduled), useValue: queue },
      ...providers,
    ],
  }).compile();
  return { scheduler: moduleRef.get(SchedulerService), moduleRef, queue };
}

describe('SchedulerService (DAT §9, tâches programmées)', () => {
  it('enregistre chaque tâche déclarée, en heure de Tunisie pour un cron', async () => {
    const { scheduler, queue } = await createScheduler([NightlyTasks, FrequentTasks]);
    await scheduler.onApplicationBootstrap();

    expect(queue.upsertJobScheduler).toHaveBeenCalledTimes(2);
    expect(queue.upsertJobScheduler).toHaveBeenCalledWith(
      'test.purge.run',
      { pattern: '0 2 * * *', tz: 'Africa/Tunis' },
      { name: 'test.purge.run' },
    );
    expect(queue.upsertJobScheduler).toHaveBeenCalledWith(
      'test.poll.run',
      { every: 600_000 },
      { name: 'test.poll.run' },
    );
  });

  it('retire les planifications qui ne sont plus déclarées', async () => {
    const queue = fakeQueue(['test.purge.run', 'old.task.removed']);
    const { scheduler } = await createScheduler([NightlyTasks], queue);
    await scheduler.onApplicationBootstrap();

    expect(queue.removeJobScheduler).toHaveBeenCalledTimes(1);
    expect(queue.removeJobScheduler).toHaveBeenCalledWith('old.task.removed');
  });

  it('refuse deux tâches avec le même id', async () => {
    const { scheduler } = await createScheduler([NightlyTasks, DuplicateTasks]);
    await expect(scheduler.onApplicationBootstrap()).rejects.toThrow(
      'Tâche programmée déclarée deux fois : test.purge.run',
    );
  });

  it('exécute la méthode nommée par le job, sur son instance', async () => {
    const { scheduler, moduleRef } = await createScheduler([NightlyTasks]);
    await expect(scheduler.run({ name: 'test.purge.run' })).resolves.toBe('purged');
    expect(moduleRef.get(NightlyTasks).calls).toBe(1);
  });

  it('échoue sur un nom de tâche inconnu (le job reste dans la file des échecs)', async () => {
    const { scheduler } = await createScheduler([NightlyTasks]);
    await expect(scheduler.run({ name: 'unknown.task' })).rejects.toThrow(
      'Tâche programmée inconnue : unknown.task',
    );
  });
});
