import { Emitter } from '@socket.io/redis-emitter';
import { Inject, Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { Redis } from 'ioredis';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';

/**
 * Envoie un message à une salle, depuis l'API comme depuis le worker (passe par Redis).
 * Messages courts : identifiant, nouvel état, version. L'écran recharge le détail par l'API (DAT §9).
 */
@Injectable()
export class RealtimePublisher implements OnApplicationShutdown {
  private readonly redis: Redis;
  private readonly emitter: Emitter;

  constructor(@Inject(ENV) env: Env) {
    this.redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 1, connectTimeout: 5_000 });
    // Les erreurs de connexion sont déjà signalées par RedisService et /health
    this.redis.on('error', () => undefined);
    this.emitter = new Emitter(this.redis);
  }

  emit(room: string, event: string, payload: unknown): void {
    this.emitter.to(room).emit(event, payload);
  }

  onApplicationShutdown(): void {
    this.redis.disconnect();
  }
}
