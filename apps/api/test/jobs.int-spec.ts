// Test d'intégration : demande les services de développement (`pnpm infra:up`).
import { randomUUID } from 'node:crypto';
import { BullModule, getQueueToken } from '@nestjs/bullmq';
import type { DynamicModule, INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { type Job, type Queue, Worker } from 'bullmq';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ConfigModule } from '../src/core/config/config.module.js';
import { parseEnv } from '../src/core/config/env.js';
import { JOBS_PREFIX } from '../src/core/jobs/job-options.js';
import { JobsModule } from '../src/core/jobs/jobs.module.js';
import { QUEUES } from '../src/core/jobs/queues.js';

// File jetable : les files du DAT ne sont jamais vidées par ce test
const testQueueName = `test-${randomUUID()}`;

// Module construit sans décorateur (Vitest ne transforme pas les décorateurs des tests)
const jobsTestModule: DynamicModule = {
  module: class JobsTestModule {},
  imports: [ConfigModule, JobsModule, BullModule.registerQueue({ name: testQueueName })],
};

describe('files BullMQ (DAT §9) avec le vrai Redis', () => {
  const connection = { url: parseEnv(process.env).REDIS_URL };
  let app: INestApplicationContext;
  let queue: Queue;
  let worker: Worker | undefined;

  beforeAll(async () => {
    app = await NestFactory.createApplicationContext(jobsTestModule, { logger: false });
    queue = app.get<Queue>(getQueueToken(testQueueName));
  });

  afterEach(async () => {
    await worker?.close();
    worker = undefined;
  });

  afterAll(async () => {
    await queue.obliterate({ force: true });
    await app.close();
  });

  /** Traite la file de test avec `handler` et attend la fin d'une tâche (réussie ou en échec définitif). */
  function processWith(handler: (job: Job) => Promise<unknown>): Promise<Job> {
    worker = new Worker(testQueueName, handler, { connection, prefix: JOBS_PREFIX });
    const current = worker;
    return new Promise((resolve) => {
      current.on('completed', resolve);
      current.on('failed', (job) => {
        if (job && job.attemptsMade >= (job.opts.attempts ?? 1)) resolve(job);
      });
    });
  }

  it('les sept files du DAT sont prêtes', async () => {
    for (const name of Object.values(QUEUES)) {
      const dat = app.get<Queue>(getQueueToken(name));
      await dat.waitUntilReady();
      expect(dat.name).toBe(name);
    }
  });

  it('une tâche reçoit les options par défaut et est traitée', async () => {
    const done = processWith(async (job) => ({ echo: job.data.value }));
    const job = await queue.add('echo', { value: 42 });
    expect(job.opts).toMatchObject({
      attempts: 5,
      backoff: { type: 'exponential', delay: 2_000 },
      removeOnFail: false,
    });

    const finished = await done;
    expect(finished.id).toBe(job.id);
    expect(finished.returnvalue).toEqual({ echo: 42 });
  });

  it('une tâche qui échoue à chaque tentative reste dans la file des échecs', async () => {
    const done = processWith(async () => {
      throw new Error('échec voulu');
    });
    // Tentatives raccourcies pour le test ; removeOnFail reste celui par défaut
    const job = await queue.add('boom', {}, { attempts: 2, backoff: { type: 'fixed', delay: 10 } });

    await done;
    const failed = await queue.getFailed();
    expect(failed.map((f) => f.id)).toContain(job.id);
    expect(failed.find((f) => f.id === job.id)?.attemptsMade).toBe(2);
  });

  it('une planification enregistrée deux fois reste unique et crée des jobs à son nom', async () => {
    const id = 'test.schedule.tick';
    // Deux démarrages (ou deux workers) enregistrent la même planification
    await queue.upsertJobScheduler(id, { every: 200 }, { name: id });
    await queue.upsertJobScheduler(id, { every: 200 }, { name: id });
    expect((await queue.getJobSchedulers()).map((s) => s.key)).toEqual([id]);

    const finished = await processWith(async (job) => job.name);
    expect(finished.returnvalue).toBe(id);

    await queue.removeJobScheduler(id);
    expect(await queue.getJobSchedulers()).toEqual([]);
  });
});
