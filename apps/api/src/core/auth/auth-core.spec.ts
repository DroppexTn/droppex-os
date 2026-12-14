import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { CryptoService } from '../crypto/crypto.service.js';
import { bearerToken } from './auth.guard.js';
import { satisfies, strongest } from './permission-level.js';
import { TokenService } from './token.service.js';

const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const keys = {
  JWT_PRIVATE_KEY: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  JWT_PUBLIC_KEY: publicKey.export({ type: 'spki', format: 'pem' }).toString(),
};
const clockAt = (iso: string) => ({ now: () => new Date(iso) });

describe('DAT §17.6 niveaux de droit', () => {
  it('un niveau supérieur inclut les inférieurs ; absent = HIDDEN', () => {
    expect(satisfies('APPROVE', 'WRITE')).toBe(true);
    expect(satisfies('WRITE', 'WRITE')).toBe(true);
    expect(satisfies('READ', 'WRITE')).toBe(false);
    expect(satisfies('HIDDEN', 'READ')).toBe(false);
    expect(satisfies(undefined, 'READ')).toBe(false);
    expect(strongest('READ', 'APPROVE')).toBe('APPROVE');
  });
});

describe('DAT §10 jetons EdDSA', () => {
  const claims = {
    userId: '0193a1b2-0000-7000-8000-000000000001',
    sessionId: 'famille',
    authVersion: 3,
  };

  it('signe et vérifie un jeton d’accès', async () => {
    const service = new TokenService(keys, clockAt('2026-12-08T10:00:00Z'));
    const token = await service.signAccess(claims, 600);
    expect(await service.verifyAccess(token)).toEqual(claims);
  });

  it('refuse un jeton expiré', async () => {
    const token = await new TokenService(keys, clockAt('2026-12-08T10:00:00Z')).signAccess(
      claims,
      600,
    );
    expect(
      await new TokenService(keys, clockAt('2026-12-08T10:11:00Z')).verifyAccess(token),
    ).toBeNull();
  });

  it('refuse un jeton signé par une autre clé', async () => {
    const other = generateKeyPairSync('ed25519');
    const forged = await new TokenService(
      {
        ...keys,
        JWT_PRIVATE_KEY: other.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
      },
      clockAt('2026-12-08T10:00:00Z'),
    ).signAccess(claims, 600);
    expect(
      await new TokenService(keys, clockAt('2026-12-08T10:00:00Z')).verifyAccess(forged),
    ).toBeNull();
  });

  it('un jeton de défi MFA n’est pas un jeton d’accès, et inversement', async () => {
    const service = new TokenService(keys, clockAt('2026-12-08T10:00:00Z'));
    const challenge = await service.signMfaChallenge(
      { userId: claims.userId, challengeId: 'defi-1', channel: 'email' },
      300,
    );
    expect(await service.verifyAccess(challenge)).toBeNull();
    expect(await service.verifyMfaChallenge(await service.signAccess(claims, 600))).toBeNull();
    expect(await service.verifyMfaChallenge(challenge)).toEqual({
      userId: claims.userId,
      challengeId: 'defi-1',
      channel: 'email',
    });
  });

  it('lit l’en-tête Authorization: Bearer', () => {
    expect(bearerToken('Bearer abc')).toBe('abc');
    expect(bearerToken('bearer abc')).toBe('abc');
    expect(bearerToken('Basic abc')).toBeNull();
    expect(bearerToken(undefined)).toBeNull();
  });
});

describe('DAT §7, §11 chiffrement et empreintes', () => {
  const crypto = new CryptoService({
    DATA_ENCRYPTION_KEY: randomBytes(32),
    HMAC_KEY: randomBytes(32),
  });

  it('chiffre (AES-256-GCM) avec un vecteur différent à chaque fois', () => {
    const a = crypto.encrypt('secret');
    expect(a).not.toBe(crypto.encrypt('secret'));
    expect(crypto.decrypt(a)).toBe('secret');
  });

  it('refuse un texte chiffré modifié', () => {
    const [version, iv, tag, data] = crypto.encrypt('secret').split('.');
    const altered = [version, iv, tag, `${data!.slice(0, -2)}AA`].join('.');
    expect(() => crypto.decrypt(altered)).toThrow();
  });

  it('empreinte HMAC stable, différente selon la clé', () => {
    const other = new CryptoService({
      DATA_ENCRYPTION_KEY: randomBytes(32),
      HMAC_KEY: randomBytes(32),
    });
    expect(crypto.hmac('x')).toBe(crypto.hmac('x'));
    expect(crypto.hmac('x')).not.toBe(other.hmac('x'));
  });
});
