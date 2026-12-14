import { createPrivateKey, createPublicKey, type KeyObject } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { SignJWT, jwtVerify, errors as joseErrors } from 'jose';
import { CLOCK, type Clock } from '../clock/clock.js';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import type { AccessClaims } from './principal.js';

const ISSUER = 'droppex-os';
const ALGORITHM = 'EdDSA';

/** Usage d'un jeton : un jeton émis pour un usage est refusé pour tout autre. */
export type TokenPurpose = 'access' | 'mfa';

/** Canal du code de connexion : e-mail aujourd'hui, SMS plus tard (décision n° 48). */
export type MfaChannelKind = 'email' | 'sms';
const MFA_CHANNELS: readonly string[] = ['email', 'sms'] satisfies MfaChannelKind[];

export interface MfaChallengeClaims {
  userId: string;
  /** Identifiant aléatoire du défi : le code envoyé lui est lié */
  challengeId: string;
  channel: MfaChannelKind;
}

/**
 * Jetons signés EdDSA (Ed25519) : jeton d'accès court (DAT §10) et jeton de défi de la double
 * authentification. Décision n° 37 de docs/open-questions.md.
 */
@Injectable()
export class TokenService {
  private readonly privateKey: KeyObject;
  private readonly publicKey: KeyObject;

  constructor(
    @Inject(ENV) env: Pick<Env, 'JWT_PRIVATE_KEY' | 'JWT_PUBLIC_KEY'>,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {
    this.privateKey = createPrivateKey(env.JWT_PRIVATE_KEY);
    this.publicKey = createPublicKey(env.JWT_PUBLIC_KEY);
  }

  signAccess(claims: AccessClaims, ttlSeconds: number): Promise<string> {
    return this.sign(
      'access',
      claims.userId,
      { sid: claims.sessionId, ver: claims.authVersion },
      ttlSeconds,
    );
  }

  /** `null` si le jeton est invalide, expiré, ou émis pour un autre usage. */
  async verifyAccess(token: string): Promise<AccessClaims | null> {
    const payload = await this.verify(token, 'access');
    if (!payload || typeof payload.sid !== 'string' || typeof payload.ver !== 'number') return null;
    return { userId: payload.sub as string, sessionId: payload.sid, authVersion: payload.ver };
  }

  signMfaChallenge(claims: MfaChallengeClaims, ttlSeconds: number): Promise<string> {
    return this.sign(
      'mfa',
      claims.userId,
      { cid: claims.challengeId, ch: claims.channel },
      ttlSeconds,
    );
  }

  async verifyMfaChallenge(token: string): Promise<MfaChallengeClaims | null> {
    const payload = await this.verify(token, 'mfa');
    if (
      !payload ||
      typeof payload.cid !== 'string' ||
      typeof payload.ch !== 'string' ||
      !MFA_CHANNELS.includes(payload.ch)
    )
      return null;
    return {
      userId: payload.sub as string,
      challengeId: payload.cid,
      channel: payload.ch as MfaChannelKind,
    };
  }

  private async sign(
    purpose: TokenPurpose,
    subject: string,
    extra: Record<string, unknown>,
    ttlSeconds: number,
  ): Promise<string> {
    const issuedAt = Math.floor(this.clock.now().getTime() / 1000);
    return new SignJWT({ ...extra, typ: purpose })
      .setProtectedHeader({ alg: ALGORITHM })
      .setIssuer(ISSUER)
      .setSubject(subject)
      .setIssuedAt(issuedAt)
      .setExpirationTime(issuedAt + ttlSeconds)
      .sign(this.privateKey);
  }

  private async verify(
    token: string,
    purpose: TokenPurpose,
  ): Promise<Record<string, unknown> | null> {
    try {
      const { payload } = await jwtVerify(token, this.publicKey, {
        issuer: ISSUER,
        algorithms: [ALGORITHM],
        currentDate: this.clock.now(),
      });
      if (payload.typ !== purpose || typeof payload.sub !== 'string') return null;
      return payload;
    } catch (error) {
      if (error instanceof joseErrors.JOSEError) return null;
      throw error;
    }
  }
}
