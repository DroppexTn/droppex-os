import { Inject, Injectable } from '@nestjs/common';
import { DomainError, Errors } from '../../../core/errors/domain-error.js';
import { RateLimiterService } from '../../../core/rate-limit/rate-limiter.service.js';
import { SettingsService } from '../../../core/settings/settings.service.js';
import { IdentitySettings } from './identity.settings.js';

/** Plafond d'un blocage progressif : 24 h. */
const MAX_LOCK_SECONDS = 86_400;

/**
 * Freins de la connexion (DAT §10 « blocage progressif après des erreurs », DAT §11 « limites plus
 * strictes ») : par adresse IP et par identifiant, en Redis (question ouverte n° 33). Les clés ne
 * contiennent que des empreintes HMAC.
 */
@Injectable()
export class LoginThrottle {
  constructor(
    @Inject(RateLimiterService) private readonly limiter: RateLimiterService,
    @Inject(SettingsService) private readonly settings: SettingsService,
  ) {}

  /** Trop d'essais depuis cette adresse : 429. */
  async checkIp(ipHash: string | undefined): Promise<void> {
    if (!ipHash) return;
    const max = await this.settings.get(IdentitySettings.loginIpPerMinute);
    const result = await this.limiter.hit(`login:ip:${ipHash}`, max, 60);
    if (!result.allowed) throw Errors.rateLimited(result.retryAfter);
  }

  /** Identifiant bloqué : 429 `AUTH_LOCKED`, avant même de vérifier le mot de passe. */
  async checkNotLocked(identifierHash: string): Promise<void> {
    const lock = await this.limiter.peek(`login:lock:${identifierHash}`);
    if (lock.count > 0) {
      throw new DomainError(
        'AUTH_LOCKED',
        429,
        'Connexion bloquée après trop d’essais, réessayer plus tard',
        undefined,
        {
          'Retry-After': String(Math.max(lock.ttl, 1)),
        },
      );
    }
  }

  /** Compte un échec ; à chaque palier de `max` échecs, blocage de durée doublée (progressif). */
  async recordFailure(identifierHash: string): Promise<void> {
    const [max, base, window] = await Promise.all([
      this.settings.get(IdentitySettings.loginMaxFailures),
      this.settings.get(IdentitySettings.loginLockBaseSeconds),
      this.settings.get(IdentitySettings.loginFailureWindowSeconds),
    ]);
    const { count } = await this.limiter.hit(
      `login:fail:${identifierHash}`,
      Number.MAX_SAFE_INTEGER,
      window,
    );
    if (count % max === 0) {
      const tier = count / max - 1;
      await this.limiter.set(
        `login:lock:${identifierHash}`,
        1,
        Math.min(base * 2 ** tier, MAX_LOCK_SECONDS),
      );
    }
  }

  async reset(identifierHash: string): Promise<void> {
    await this.limiter.reset(`login:fail:${identifierHash}`);
  }
}
