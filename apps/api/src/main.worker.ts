import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { parseEnv } from './core/config/env.js';
import { WorkerModule } from './worker.module.js';

async function bootstrap(): Promise<void> {
  // Files traitées par ce worker (DAT §9) : lues avant la création du module, qui en dépend
  const queues = parseEnv(process.env).WORKER_QUEUES;
  const app = await NestFactory.createApplicationContext(WorkerModule.register(queues));
  // Arrêt propre (SIGINT / SIGTERM) : les jobs en cours finissent, puis les connexions se ferment.
  // Les workers BullMQ gardent le processus en vie jusque-là.
  app.enableShutdownHooks();
  Logger.log(`worker started (files : ${queues.join(', ')})`, 'Worker');
}

await bootstrap();
