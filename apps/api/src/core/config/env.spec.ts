import { describe, expect, it } from 'vitest';
import { parseEnv } from './env.js';

const valid = {
  DATABASE_URL: 'postgresql://user:motdepasse@127.0.0.1:5432/db',
  REDIS_URL: 'redis://:motdepasse@127.0.0.1:6379',
  S3_ENDPOINT: 'http://127.0.0.1:8333',
  S3_ACCESS_KEY_ID: 'cle',
  S3_SECRET_ACCESS_KEY: 'motdepasse',
  S3_BUCKET: 'bucket',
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
});
