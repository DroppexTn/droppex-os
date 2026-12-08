import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { WorkerModule } from './worker.module.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(WorkerModule);
  // Arrêt propre (SIGINT / SIGTERM) : les jobs en cours finissent, puis les connexions se ferment.
  // Les workers BullMQ gardent le processus en vie jusque-là.
  app.enableShutdownHooks();
  Logger.log('worker started', 'Worker');
}

await bootstrap();
