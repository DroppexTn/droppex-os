import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import { Global, Inject, Injectable, Module } from '@nestjs/common';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const FORMAT_VERSION = 'v1';

/**
 * Chiffrement des colonnes `*_enc` (AES-256-GCM) et empreintes HMAC-SHA256 avec une clé distincte
 * (DAT §7 « Données très sensibles », §11).
 */
@Injectable()
export class CryptoService {
  private readonly encryptionKey: Buffer;
  private readonly hmacKey: Buffer;

  constructor(@Inject(ENV) env: Pick<Env, 'DATA_ENCRYPTION_KEY' | 'HMAC_KEY'>) {
    this.encryptionKey = env.DATA_ENCRYPTION_KEY;
    this.hmacKey = env.HMAC_KEY;
  }

  /** Format : `v1.<iv>.<tag>.<chiffré>` en base64url. */
  encrypt(plain: string): string {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, this.encryptionKey, iv);
    const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return [FORMAT_VERSION, iv, tag, data]
      .map((p) => (typeof p === 'string' ? p : p.toString('base64url')))
      .join('.');
  }

  decrypt(sealed: string): string {
    const [version, iv, tag, data] = sealed.split('.');
    if (version !== FORMAT_VERSION || !iv || !tag || data === undefined) {
      throw new Error('Format chiffré inconnu');
    }
    const decipher = createDecipheriv(ALGORITHM, this.encryptionKey, Buffer.from(iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(data, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  }

  /** Empreinte HMAC-SHA256 (base64url) : jetons, identifiants dans Redis, adresses IP. */
  hmac(value: string): string {
    return createHmac('sha256', this.hmacKey).update(value, 'utf8').digest('base64url');
  }

  /** Comparaison à temps constant de deux empreintes. */
  equals(a: string, b: string): boolean {
    const left = Buffer.from(a);
    const right = Buffer.from(b);
    return left.length === right.length && timingSafeEqual(left, right);
  }

  /** Jeton aléatoire (base64url), 32 octets par défaut. */
  randomToken(bytes = 32): string {
    return randomBytes(bytes).toString('base64url');
  }
}

@Global()
@Module({ providers: [CryptoService], exports: [CryptoService] })
export class CryptoModule {}
