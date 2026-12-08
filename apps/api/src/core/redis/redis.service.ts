import { Inject, Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { Redis } from 'ioredis';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';

@Injectable()
export class RedisService implements OnApplicationShutdown {
  /** Connexion générale (cache, limites). BullMQ et Socket.IO ouvriront les leurs. */
  readonly client: Redis;
  private readonly logger = new Logger(RedisService.name);

  constructor(@Inject(ENV) env: Env) {
    this.client = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 1, connectTimeout: 5_000 });
    // Code seul : le message peut contenir l'adresse du serveur
    this.client.on('error', (error: NodeJS.ErrnoException) =>
      this.logger.warn(`Redis indisponible (${error.code ?? error.name})`),
    );
  }

  async ping(): Promise<void> {
    await this.client.ping();
  }

  async onApplicationShutdown(): Promise<void> {
    // quit() attend une connexion : si Redis est injoignable, on coupe
    if (this.client.status === 'ready') await this.client.quit();
    else this.client.disconnect();
  }
}
