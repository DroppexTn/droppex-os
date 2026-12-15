import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { QUEUES } from '../jobs/queues.js';
import { parseEnv } from './env.js';

const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const pemBase64 = (pem: string | Buffer) => Buffer.from(pem).toString('base64');

const valid = {
  JWT_PRIVATE_KEY: pemBase64(privateKey.export({ type: 'pkcs8', format: 'pem' })),
  JWT_PUBLIC_KEY: pemBase64(publicKey.export({ type: 'spki', format: 'pem' })),
  HMAC_KEY: randomBytes(32).toString('base64'),
  DATA_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
  DATABASE_URL: 'postgresql://user:motdepasse@127.0.0.1:5432/db',
  REDIS_URL: 'redis://:motdepasse@127.0.0.1:6379',
  S3_ENDPOINT: 'http://127.0.0.1:8333',
  S3_ACCESS_KEY_ID: 'cle',
  S3_SECRET_ACCESS_KEY: 'motdepasse',
  S3_BUCKET: 'bucket',
  SMTP_URL: 'smtp://127.0.0.1:1025',
};

describe('parseEnv', () => {
  it('applique les valeurs par défaut', () => {
    expect(parseEnv(valid)).toMatchObject({
      PORT: 3000,
      NODE_ENV: 'development',
      S3_REGION: 'us-east-1',
      WEB_ORIGINS: ['http://localhost:5173', 'http://localhost:5174'],
    });
  });

  it('nomme toutes les variables manquantes ou vides', () => {
    const { DATABASE_URL: _, ...rest } = valid;
    expect(() => parseEnv({ ...rest, S3_BUCKET: '' })).toThrow(/DATABASE_URL[\s\S]*S3_BUCKET/);
  });

  it('ne recopie jamais une valeur dans le message d’erreur', () => {
    let message = '';
    try {
      parseEnv({ ...valid, DATABASE_URL: 'mysql://user:motdepasse@hote/db', PORT: 'motdepasse' });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain('DATABASE_URL');
    expect(message).not.toContain('motdepasse');
  });

  it('WORKER_QUEUES : toutes les files si la variable est absente ou vide (DAT §9)', () => {
    const all = Object.values(QUEUES);
    expect(parseEnv(valid).WORKER_QUEUES).toEqual(all);
    expect(parseEnv({ ...valid, WORKER_QUEUES: '  ' }).WORKER_QUEUES).toEqual(all);
  });

  it('WORKER_QUEUES : lit une liste séparée par des virgules, sans doublon', () => {
    expect(parseEnv({ ...valid, WORKER_QUEUES: 'events, scheduled,events' }).WORKER_QUEUES).toEqual(
      ['events', 'scheduled'],
    );
  });

  it('WORKER_QUEUES : refuse une file inconnue sans recopier la valeur', () => {
    let message = '';
    try {
      parseEnv({ ...valid, WORKER_QUEUES: 'events,fileinconnue' });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain('WORKER_QUEUES');
    expect(message).not.toContain('fileinconnue');
  });

  it('lit WEB_ORIGINS comme une liste séparée par des virgules', () => {
    expect(
      parseEnv({ ...valid, WEB_ORIGINS: 'https://a.test, https://b.test' }).WEB_ORIGINS,
    ).toEqual(['https://a.test', 'https://b.test']);
  });

  it('traite une clé Firebase vide comme absente (notifications désactivées)', () => {
    expect(
      parseEnv({ ...valid, GOOGLE_APPLICATION_CREDENTIALS: '' }).GOOGLE_APPLICATION_CREDENTIALS,
    ).toBeUndefined();
  });

  it('refuse une clé de chiffrement qui ne fait pas 32 octets, sans la recopier', () => {
    const short = randomBytes(16).toString('base64');
    expect(() => parseEnv({ ...valid, DATA_ENCRYPTION_KEY: short })).toThrow(/DATA_ENCRYPTION_KEY/);
    expect(() => parseEnv({ ...valid, DATA_ENCRYPTION_KEY: short })).not.toThrow(short);
  });

  it('exige un serveur SMTP (codes de connexion, décision n° 48)', () => {
    const { SMTP_URL: _, ...rest } = valid;
    expect(() => parseEnv(rest)).toThrow(/SMTP_URL/);
    expect(() => parseEnv({ ...valid, SMTP_URL: 'http://mail' })).toThrow(/SMTP_URL/);
    expect(parseEnv(valid).MAIL_FROM).toBe('Droppex <no-reply@droppex.com>');
  });

  it('refuse une clé de signature qui n’est pas un PEM', () => {
    expect(() => parseEnv({ ...valid, JWT_PUBLIC_KEY: 'abc' })).toThrow(/JWT_PUBLIC_KEY/);
  });
});
