import { Inject, Injectable } from '@nestjs/common';
import { RedisService } from '../../../../core/redis/redis.service.js';
import { SettingsService } from '../../../../core/settings/settings.service.js';
import { IdentitySettings } from '../identity.settings.js';

const lockKey = (familyId: string) => `droppex:identity:screen-lock:${familyId}`;

/**
 * Écran verrouillé, noté sur la session (famille de jetons) dans Redis (décision n° 101) : recharger la
 * page ou vider le stockage du navigateur ne déverrouille pas. Ce n'est **pas** un verrou d'API : aucune
 * route n'est refusée pendant le verrouillage, les actions en cours continuent.
 */
@Injectable()
export class ScreenLockStore {
  constructor(
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(SettingsService) private readonly settings: SettingsService,
  ) {}

  /** Gardé au plus la vie d'une famille de jetons (`identity.refresh_token_days`). */
  async lock(familyId: string): Promise<void> {
    const days = await this.settings.get(IdentitySettings.refreshTokenDays);
    await this.redis.client.set(lockKey(familyId), '1', 'EX', days * 86_400);
  }

  async unlock(familyId: string): Promise<void> {
    await this.redis.client.del(lockKey(familyId));
  }

  async isLocked(familyId: string): Promise<boolean> {
    return (await this.redis.client.exists(lockKey(familyId))) === 1;
  }
}
