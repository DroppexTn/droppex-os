import { randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { AuditService } from '../../../core/audit/audit.service.js';
import { TokenService, type MfaChallengeClaims } from '../../../core/auth/token.service.js';
import { CLOCK, type Clock } from '../../../core/clock/clock.js';
import { CryptoService } from '../../../core/crypto/crypto.service.js';
import { Transactional } from '../../../core/database/transactions.js';
import { DomainError, Errors } from '../../../core/errors/domain-error.js';
import { RateLimiterService } from '../../../core/rate-limit/rate-limiter.service.js';
import { RedisService } from '../../../core/redis/redis.service.js';
import { SettingsService } from '../../../core/settings/settings.service.js';
import {
  base32Decode,
  base32Encode,
  otpauthUri,
  TOTP_PERIOD_SECONDS,
  verifyTotp,
} from '../domain/totp.js';
import { IdentityRepository } from '../infrastructure/identity.repository.js';
import { IdentitySettings } from './identity.settings.js';
import { type ClientInfo, type IssuedTokens, SessionIssuer } from './session-issuer.js';

const challengeInvalid = () =>
  new DomainError('MFA_CHALLENGE_INVALID', 401, 'Étape de connexion expirée, se reconnecter');
const codeInvalid = () =>
  new DomainError('MFA_CODE_INVALID', 401, 'Code de vérification incorrect');

/**
 * Double authentification TOTP (DAT §10) : enrôlement de l'application d'authentification, puis
 * vérification du code pour terminer la connexion. Essais limités, code jamais réutilisable (DAT §11).
 */
@Injectable()
export class MfaCommand {
  constructor(
    @Inject(TokenService) private readonly tokens: TokenService,
    @Inject(IdentityRepository) private readonly repository: IdentityRepository,
    @Inject(CryptoService) private readonly crypto: CryptoService,
    @Inject(RateLimiterService) private readonly limiter: RateLimiterService,
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(SettingsService) private readonly settings: SettingsService,
    @Inject(SessionIssuer) private readonly sessions: SessionIssuer,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Nouveau secret, montré une seule fois (QR code) ; actif après le premier code juste. */
  async enroll(challengeToken: string): Promise<{ secret: string; otpauthUri: string }> {
    const challenge = await this.challenge(challengeToken);
    if (!challenge.enrollment) throw challengeInvalid();
    const user = await this.repository.findWithRights(challenge.userId);
    if (!user || user.status !== 'ACTIVE' || user.mfaEnabled) throw challengeInvalid();
    const secret = base32Encode(randomBytes(20));
    await this.repository.saveMfaSecret(user.id, this.crypto.encrypt(secret));
    return { secret, otpauthUri: otpauthUri(secret, user.email ?? user.phone ?? user.displayName) };
  }

  async verify(challengeToken: string, code: string, client: ClientInfo): Promise<IssuedTokens> {
    const challenge = await this.challenge(challengeToken);
    const max = await this.settings.get(IdentitySettings.mfaMaxAttempts);
    const attempts = await this.limiter.hit(`mfa:${challenge.userId}`, max, 15 * 60);
    if (!attempts.allowed) throw Errors.rateLimited(attempts.retryAfter);

    const user = await this.repository.findWithRights(challenge.userId);
    if (!user || user.status !== 'ACTIVE' || !user.mfaSecretEnc) throw challengeInvalid();
    if (challenge.enrollment === user.mfaEnabled) throw challengeInvalid();

    const step = verifyTotp(
      base32Decode(this.crypto.decrypt(user.mfaSecretEnc)),
      code,
      this.clock.now(),
    );
    // Un code déjà utilisé est refusé (rejeu)
    const fresh =
      step !== null &&
      (await this.redis.client.set(
        `droppex:identity:totp-used:${user.id}:${step}`,
        '1',
        'EX',
        TOTP_PERIOD_SECONDS * 4,
        'NX',
      )) === 'OK';
    if (!fresh) {
      await this.audit.record({
        action: 'identity.user.mfa_failed',
        targetType: 'user',
        targetId: user.id,
        actorUserId: user.id,
      });
      throw codeInvalid();
    }
    await this.limiter.reset(`mfa:${user.id}`);
    return this.complete(user.id, user.authVersion, !user.mfaEnabled, client);
  }

  @Transactional()
  private async complete(
    userId: string,
    authVersion: number,
    enabling: boolean,
    client: ClientInfo,
  ): Promise<IssuedTokens> {
    if (enabling) {
      await this.repository.enableMfa(userId);
      await this.audit.record({
        action: 'identity.user.mfa_enabled',
        targetType: 'user',
        targetId: userId,
        actorUserId: userId,
      });
    }
    return this.sessions.startSession({ id: userId, authVersion }, client, 'password+totp');
  }

  private async challenge(token: string): Promise<MfaChallengeClaims> {
    const claims = await this.tokens.verifyMfaChallenge(token);
    if (!claims) throw challengeInvalid();
    return claims;
  }
}
