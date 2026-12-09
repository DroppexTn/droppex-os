import { Inject, Injectable } from '@nestjs/common';
import { AuditService } from '../../../core/audit/audit.service.js';
import {
  TokenService,
  type MfaChallengeClaims,
  type MfaChannelKind,
} from '../../../core/auth/token.service.js';
import { CLOCK, type Clock } from '../../../core/clock/clock.js';
import { CryptoService } from '../../../core/crypto/crypto.service.js';
import { Transactional } from '../../../core/database/transactions.js';
import { DomainError, Errors } from '../../../core/errors/domain-error.js';
import { RateLimiterService } from '../../../core/rate-limit/rate-limiter.service.js';
import { SettingsService } from '../../../core/settings/settings.service.js';
import { IdentityRepository, type UserWithRights } from '../infrastructure/identity.repository.js';
import { IdentitySettings } from './identity.settings.js';
import { MfaChannels, type MfaCodeChannel } from './mfa-channels.js';
import { MfaCodeStore } from './mfa-code.store.js';
import { assertAudienceAllowed } from './client-access.js';
import { type ClientInfo, type IssuedTokens, SessionIssuer } from './session-issuer.js';

const challengeInvalid = () =>
  new DomainError('MFA_CHALLENGE_INVALID', 401, 'Étape de connexion expirée, se reconnecter');
const codeInvalid = () =>
  new DomainError('MFA_CODE_INVALID', 401, 'Code de vérification incorrect ou expiré');
const deliveryFailed = () =>
  new DomainError(
    'MFA_DELIVERY_FAILED',
    503,
    'Le code de vérification n’a pas pu être envoyé, réessayer dans un instant',
  );
const emailMissing = () =>
  new DomainError(
    'MFA_EMAIL_MISSING',
    403,
    'Aucune adresse e-mail sur ce compte pour recevoir le code de vérification',
  );
const resendTooSoon = (retryAfter: number) =>
  new DomainError(
    'MFA_RESEND_TOO_SOON',
    429,
    'Un code vient d’être envoyé, patienter avant d’en demander un autre',
    undefined,
    { 'Retry-After': String(retryAfter) },
  );

/** Étape « code de vérification » renvoyée par la connexion. */
export interface MfaChallenge {
  status: 'MFA_REQUIRED';
  channel: MfaChannelKind;
  /** Destination masquée (`a***n@droppex.com`) */
  destination: string;
  challengeToken: string;
  expiresIn: number;
}

/**
 * Double authentification par code envoyé (décision n° 48, à la place du TOTP du DAT §10) : code à
 * 6 chiffres par e-mail, lié au défi, à usage unique, essais et envois limités (DAT §11).
 * Le SMS s'ajoutera comme un autre canal (`mfa-channels.ts`).
 */
@Injectable()
export class MfaCommand {
  constructor(
    @Inject(TokenService) private readonly tokens: TokenService,
    @Inject(IdentityRepository) private readonly repository: IdentityRepository,
    @Inject(CryptoService) private readonly crypto: CryptoService,
    @Inject(RateLimiterService) private readonly limiter: RateLimiterService,
    @Inject(SettingsService) private readonly settings: SettingsService,
    @Inject(SessionIssuer) private readonly sessions: SessionIssuer,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(MfaChannels) private readonly channels: MfaChannels,
    @Inject(MfaCodeStore) private readonly codes: MfaCodeStore,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Après un mot de passe juste : ouvre un défi et envoie le premier code. */
  async start(user: UserWithRights): Promise<MfaChallenge> {
    const channel = this.channels.pick(user);
    if (!channel) throw emailMissing();
    const expiresIn = await this.settings.get(IdentitySettings.mfaChallengeSeconds);
    const challengeId = this.crypto.randomToken(16);
    const challengeToken = await this.tokens.signMfaChallenge(
      { userId: user.id, challengeId, channel: channel.kind },
      expiresIn,
    );
    const destination = await this.deliver(user, challengeId, channel, expiresIn);
    return {
      status: 'MFA_REQUIRED',
      channel: channel.kind,
      destination,
      challengeToken,
      expiresIn,
    };
  }

  /** Nouveau code pour le même défi ; l'ancien ne vaut plus rien. */
  async resend(challengeToken: string): Promise<{ channel: MfaChannelKind; destination: string }> {
    const challenge = await this.challenge(challengeToken);
    const user = await this.repository.findWithRights(challenge.userId);
    const channel = this.channels.byKind(challenge.channel);
    if (!user || user.status !== 'ACTIVE' || !channel?.destinationOf(user))
      throw challengeInvalid();
    const challengeSeconds = await this.settings.get(IdentitySettings.mfaChallengeSeconds);
    const destination = await this.deliver(user, challenge.challengeId, channel, challengeSeconds);
    return { channel: channel.kind, destination };
  }

  async verify(challengeToken: string, code: string, client: ClientInfo): Promise<IssuedTokens> {
    const challenge = await this.challenge(challengeToken);
    const max = await this.settings.get(IdentitySettings.mfaMaxAttempts);
    const attempts = await this.limiter.hit(`mfa:${challenge.userId}`, max, 15 * 60);
    if (!attempts.allowed) {
      // Le code en cours ne vaut plus rien : il faudra en demander un autre
      await this.codes.revoke(challenge.challengeId);
      throw Errors.rateLimited(attempts.retryAfter);
    }

    const user = await this.repository.findWithRights(challenge.userId);
    if (!user || user.status !== 'ACTIVE') throw challengeInvalid();
    // Décision n° 52 : le défi a pu être ouvert par une autre application
    assertAudienceAllowed(client.app, user.audience);

    if (!(await this.codes.consume(challenge.challengeId, code, this.clock.now()))) {
      await this.audit.record({
        action: 'identity.user.mfa_failed',
        targetType: 'user',
        targetId: user.id,
        actorUserId: user.id,
        after: { channel: challenge.channel },
      });
      throw codeInvalid();
    }
    await this.limiter.reset(`mfa:${user.id}`);
    return this.complete(user, client);
  }

  @Transactional()
  private complete(user: UserWithRights, client: ClientInfo): Promise<IssuedTokens> {
    return this.sessions.startSession(user, client, 'password+email_code');
  }

  /** Tire et envoie un code ; renvoie la destination masquée. */
  private async deliver(
    user: UserWithRights,
    challengeId: string,
    channel: MfaCodeChannel,
    challengeSeconds: number,
  ): Promise<string> {
    const [codeSeconds, cooldownSeconds, maxSends] = await Promise.all([
      this.settings.get(IdentitySettings.mfaCodeSeconds),
      this.settings.get(IdentitySettings.mfaResendCooldownSeconds),
      this.settings.get(IdentitySettings.mfaMaxSends),
    ]);
    // Le code ne vit pas plus longtemps que le défi
    const validity = Math.min(codeSeconds, challengeSeconds);
    const issued = await this.codes.issue(challengeId, this.clock.now(), {
      codeSeconds: validity,
      challengeSeconds,
      cooldownSeconds,
      maxSends,
    });
    if (issued.status === 'CHALLENGE_DONE') throw challengeInvalid();
    if (issued.status !== 'ISSUED')
      throw issued.status === 'TOO_SOON'
        ? resendTooSoon(issued.retryAfter)
        : Errors.rateLimited(issued.retryAfter);

    try {
      await channel.send(user, issued.code, validity);
    } catch {
      await this.codes.withdraw(challengeId);
      throw deliveryFailed();
    }
    // Hors transaction : la trace reste même si la suite échoue (DAT §11). Jamais la destination ni le code
    await this.audit.record({
      action: 'identity.user.mfa_code_sent',
      targetType: 'user',
      targetId: user.id,
      actorUserId: user.id,
      after: { channel: channel.kind },
    });
    return channel.mask(channel.destinationOf(user)!);
  }

  private async challenge(token: string): Promise<MfaChallengeClaims> {
    const claims = await this.tokens.verifyMfaChallenge(token);
    if (!claims) throw challengeInvalid();
    return claims;
  }
}
