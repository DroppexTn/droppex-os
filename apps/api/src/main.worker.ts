import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { WorkerModule } from './worker.module.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(WorkerModule);
  app.enableShutdownHooks();
  Logger.log('worker started', 'Worker');

  // Aucun traitement BullMQ pour l'instant : on garde le processus en vie
  // jusqu'à l'arrêt (SIGINT / SIGTERM), géré par enableShutdownHooks.
  setInterval(() => undefined, 60_000);
}

await bootstrap();
