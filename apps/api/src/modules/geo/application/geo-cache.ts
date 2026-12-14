import { Inject, Injectable } from '@nestjs/common';
import { RedisService } from '../../../core/redis/redis.service.js';
import { SettingsService } from '../../../core/settings/settings.service.js';
import { GeoSettings } from './geo.settings.js';

const VERSION_KEY = 'droppex:geo:cache-version';

/**
 * Cache Redis du référentiel (DAT §9). Chaque écriture change la version du cache : toutes les
 * entrées précédentes deviennent inutilisées d'un coup et expirent seules.
 */
@Injectable()
export class GeoCache {
  constructor(
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(SettingsService) private readonly settings: SettingsService,
  ) {}

  async getOrLoad<T>(name: string, load: () => Promise<T>): Promise<T> {
    const version = (await this.redis.client.get(VERSION_KEY)) ?? '0';
    const key = `droppex:geo:v${version}:${name}`;
    const cached = await this.redis.client.get(key);
    if (cached !== null) return JSON.parse(cached) as T;
    const value = await load();
    const ttl = await this.settings.get(GeoSettings.cacheSeconds);
    await this.redis.client.set(key, JSON.stringify(value), 'EX', ttl);
    return value;
  }

  /** À appeler après chaque écriture validée. */
  async invalidate(): Promise<void> {
    await this.redis.client.incr(VERSION_KEY);
  }
}
