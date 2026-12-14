import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ApiModule } from './api.module.js';
import { ENV } from './core/config/config.module.js';
import { DOCS_PATH, setupDocs } from './core/docs/setup-docs.js';
import { configureHttp } from './core/http/configure-http.js';
import { setupRealtime } from './core/realtime/setup-realtime.js';
import type { Env } from './core/config/env.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(ApiModule);
  app.enableShutdownHooks();
  configureHttp(app);
  setupDocs(app);
  setupRealtime(app);
  const { PORT: port } = app.get<Env>(ENV);
  await app.listen(port);
  Logger.log(`API démarrée sur http://localhost:${port}`, 'Bootstrap');
  Logger.log(`Documentation : http://localhost:${port}/${DOCS_PATH}`, 'Bootstrap');
}

await bootstrap();
