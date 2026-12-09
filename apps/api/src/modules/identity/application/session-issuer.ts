import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import { AuditService } from '../../../core/audit/audit.service.js';
import { TokenService } from '../../../core/auth/token.service.js';
import { CLOCK, type Clock } from '../../../core/clock/clock.js';
import { CryptoService } from '../../../core/crypto/crypto.service.js';
import { CONTEXT_KEYS } from '../../../core/request-context/request-context.js';
import { SettingsService } from '../../../core/settings/settings.service.js';
import { IdentityRepository } from '../infrastructure/identity.repository.js';
import { IdentitySettings } from './identity.settings.js';
import type { ClientApp } from '../domain/client-apps.js';

export interface IssuedTokens {
  accessToken: string;
  /** Durée de vie du jeton d'accès, en secondes */
  expiresIn: number;
  refreshToken: string;
  refreshExpiresAt: Date;
}

export interface ClientInfo {
  /** Application qui se connecte (décision n° 52) */
  app: ClientApp;
  userAgent?: string;
}

/** Durée de vie restante d'une famille de jetons : fixée à la connexion, jamais prolongée. */
export interface SessionFamily {
  familyId: string;
  expiresAt: Date;
}

/**
 * Émission des jetons (DAT §10) : jeton d'accès EdDSA court + jeton de renouvellement opaque,
 * dont seule l'empreinte HMAC est stockée. À appeler dans la transaction de l'action.
 */
@Injectable()
export class SessionIssuer {
  constructor(
    @Inject(IdentityRepository) private readonly repository: IdentityRepository,
    @Inject(TokenService) private readonly tokens: TokenService,
    @Inject(CryptoService) private readonly crypto: CryptoService,
    @Inject(SettingsService) private readonly settings: SettingsService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(ClsService) private readonly cls: ClsService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Nouvelle connexion : nouvelle famille de jetons, audit `identity.user.logged_in`. */
  async startSession(
    user: { id: string; authVersion: number },
    client: ClientInfo,
    method: 'password' | 'password+email_code',
  ): Promise<IssuedTokens> {
    const now = this.clock.now();
    const days = await this.settings.get(IdentitySettings.refreshTokenDays);
    const family: SessionFamily = {
      familyId: randomUUID(),
      expiresAt: new Date(now.getTime() + days * 86_400_000),
    };
    const tokens = await this.issue(user, family, client);
    await this.repository.markLoggedIn(user.id, now);
    await this.audit.record({
      action: 'identity.user.logged_in',
      targetType: 'user',
      targetId: user.id,
      actorUserId: user.id,
      after: { method },
    });
    return tokens;
  }

  /** Jetons d'une famille existante (rotation). */
  async issue(
    user: { id: string; authVersion: number },
    family: SessionFamily,
    client: ClientInfo,
  ): Promise<IssuedTokens> {
    const refreshToken = this.crypto.randomToken();
    await this.repository.createSession({
      userId: user.id,
      familyId: family.familyId,
      refreshHash: this.crypto.hmac(refreshToken),
      expiresAt: family.expiresAt,
      userAgent: client.userAgent?.slice(0, 200),
      ipHash: this.cls.isActive()
        ? this.cls.get<string | undefined>(CONTEXT_KEYS.ipHash)
        : undefined,
    });
    const expiresIn = await this.settings.get(IdentitySettings.accessTokenSeconds);
    const accessToken = await this.tokens.signAccess(
      { userId: user.id, sessionId: family.familyId, authVersion: user.authVersion },
      expiresIn,
    );
    return { accessToken, expiresIn, refreshToken, refreshExpiresAt: family.expiresAt };
  }
}
