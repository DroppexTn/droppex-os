import type { INestApplication } from '@nestjs/common';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import { RedisIoAdapter } from './redis-io.adapter.js';

/** Branche Socket.IO sur Redis. À appeler avant `listen` (main.api.ts et tests). */
export function setupRealtime(app: INestApplication): void {
  const env = app.get<Env>(ENV);
  app.useWebSocketAdapter(new RedisIoAdapter(app, env.REDIS_URL, env.WEB_ORIGINS));
}
