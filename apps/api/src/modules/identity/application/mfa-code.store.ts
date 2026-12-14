import { randomInt } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { CryptoService } from '../../../core/crypto/crypto.service.js';
import { RedisService } from '../../../core/redis/redis.service.js';

const PREFIX = 'droppex:identity:mfa-code:';
export const MFA_CODE_DIGITS = 6;

/**
 * Enregistre un nouveau code (scripts atomiques : deux requêtes simultanées ne passent pas toutes les deux).
 * KEYS : défi, délai entre envois. ARGV : empreinte, fin de validité (s), durée du défi (s), délai (s), envois max.
 * Retour : { n >= 1 (nombre d'envois), 0 } | { -1 défi terminé } | { -2, attente } | { -3, attente }.
 */
const ISSUE = `
if redis.call('HGET', KEYS[1], 'done') then return {-1, 0} end
local wait = redis.call('TTL', KEYS[2])
if wait > 0 then return {-2, wait} end
local sends = tonumber(redis.call('HGET', KEYS[1], 'sends') or '0')
if sends >= tonumber(ARGV[5]) then return {-3, math.max(redis.call('TTL', KEYS[1]), 1)} end
redis.call('HSET', KEYS[1], 'h', ARGV[1], 'exp', ARGV[2], 'sends', sends + 1)
redis.call('EXPIRE', KEYS[1], ARGV[3])
redis.call('SET', KEYS[2], '1', 'EX', ARGV[4])
return {sends + 1, 0}
`;

/** KEYS : défi. ARGV : empreinte, maintenant (s). Retour 1 si le code est juste, valable et pas encore utilisé. */
const CONSUME = `
local h = redis.call('HGET', KEYS[1], 'h')
if not h or h ~= ARGV[1] or tonumber(redis.call('HGET', KEYS[1], 'exp')) < tonumber(ARGV[2]) then return 0 end
redis.call('HDEL', KEYS[1], 'h')
redis.call('HSET', KEYS[1], 'done', '1')
return 1
`;

export type IssueResult =
  | { status: 'ISSUED'; code: string }
  | { status: 'CHALLENGE_DONE' }
  | { status: 'TOO_SOON' | 'TOO_MANY'; retryAfter: number };

/**
 * Codes de connexion à usage unique (décision n° 48), liés à un défi. Redis ne garde que l'empreinte HMAC
 * du code (jamais le code en clair), sa fin de validité et le nombre d'envois.
 */
@Injectable()
export class MfaCodeStore {
  constructor(
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(CryptoService) private readonly crypto: CryptoService,
  ) {}

  /** Tire un nouveau code, qui remplace le précédent. */
  async issue(
    challengeId: string,
    now: Date,
    limits: {
      codeSeconds: number;
      challengeSeconds: number;
      cooldownSeconds: number;
      maxSends: number;
    },
  ): Promise<IssueResult> {
    const code = String(randomInt(0, 10 ** MFA_CODE_DIGITS)).padStart(MFA_CODE_DIGITS, '0');
    const [result, wait] = (await this.redis.client.eval(
      ISSUE,
      2,
      PREFIX + challengeId,
      `${PREFIX}${challengeId}:cooldown`,
      this.fingerprint(challengeId, code),
      String(seconds(now) + limits.codeSeconds),
      String(limits.challengeSeconds),
      String(limits.cooldownSeconds),
      String(limits.maxSends),
    )) as [number, number];
    if (result === -1) return { status: 'CHALLENGE_DONE' };
    if (result === -2) return { status: 'TOO_SOON', retryAfter: wait };
    if (result === -3) return { status: 'TOO_MANY', retryAfter: wait };
    return { status: 'ISSUED', code };
  }

  /** Code non remis (envoi en échec) : retiré, et un nouvel envoi est permis tout de suite. */
  async withdraw(challengeId: string): Promise<void> {
    await this.redis.client
      .multi()
      .hdel(PREFIX + challengeId, 'h')
      .del(`${PREFIX}${challengeId}:cooldown`)
      .exec();
  }

  /** `true` une seule fois, pour le bon code encore valable ; le défi est ensuite terminé. */
  async consume(challengeId: string, code: string, now: Date): Promise<boolean> {
    const result = await this.redis.client.eval(
      CONSUME,
      1,
      PREFIX + challengeId,
      this.fingerprint(challengeId, code),
      String(seconds(now)),
    );
    return result === 1;
  }

  /** Trop d'essais : le code en cours ne vaut plus rien, il faut en demander un autre. */
  async revoke(challengeId: string): Promise<void> {
    await this.redis.client.hdel(PREFIX + challengeId, 'h');
  }

  private fingerprint(challengeId: string, code: string): string {
    return this.crypto.hmac(`mfa-code:${challengeId}:${code}`);
  }
}

const seconds = (at: Date) => Math.floor(at.getTime() / 1000);
