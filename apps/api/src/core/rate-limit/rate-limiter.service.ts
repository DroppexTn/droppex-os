import { Global, Inject, Injectable, Module } from '@nestjs/common';
import { RedisService } from '../redis/redis.service.js';

const PREFIX = 'droppex:limit:';

export interface LimitResult {
  allowed: boolean;
  count: number;
  /** Secondes avant de pouvoir réessayer (0 si autorisé) */
  retryAfter: number;
}

/**
 * Compteurs en Redis (DAT §11 « limites plus strictes sur la connexion et les codes »), partagés entre
 * instances. Fenêtre fixe : simple et suffisant pour freiner les essais répétés.
 * Les clés ne contiennent jamais de donnée personnelle en clair : passer une empreinte HMAC.
 */
@Injectable()
export class RateLimiterService {
  constructor(@Inject(RedisService) private readonly redis: RedisService) {}

  /** Compte un essai ; refusé au-delà de `limit` essais dans la fenêtre. */
  async hit(key: string, limit: number, windowSeconds: number): Promise<LimitResult> {
    const fullKey = PREFIX + key;
    const [[, count], [, ttl]] = (await this.redis.client
      .multi()
      .incr(fullKey)
      .ttl(fullKey)
      .exec()) as [[null, number], [null, number]];
    if (ttl < 0) await this.redis.client.expire(fullKey, windowSeconds);
    const remaining = ttl < 0 ? windowSeconds : ttl;
    return { allowed: count <= limit, count, retryAfter: count <= limit ? 0 : remaining };
  }

  /** Nombre d'essais dans la fenêtre en cours, et secondes restantes. */
  async peek(key: string): Promise<{ count: number; ttl: number }> {
    const fullKey = PREFIX + key;
    const [[, value], [, ttl]] = (await this.redis.client
      .multi()
      .get(fullKey)
      .ttl(fullKey)
      .exec()) as [[null, string | null], [null, number]];
    return { count: value ? Number(value) : 0, ttl: Math.max(ttl, 0) };
  }

  /** Pose une valeur avec une durée (blocage). */
  async set(key: string, value: number, seconds: number): Promise<void> {
    await this.redis.client.set(PREFIX + key, String(value), 'EX', seconds);
  }

  async reset(key: string): Promise<void> {
    await this.redis.client.del(PREFIX + key);
  }
}

@Global()
@Module({ providers: [RateLimiterService], exports: [RateLimiterService] })
export class RateLimitModule {}
