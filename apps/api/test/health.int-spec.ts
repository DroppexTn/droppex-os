// Test d'intégration : demande les services de développement (`pnpm infra:up`).
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ApiModule } from '../src/api.module.js';

describe('santé de l’API avec les vrais services', () => {
  let app: INestApplication;
  let url: string;

  beforeAll(async () => {
    app = await NestFactory.create(ApiModule, { logger: false });
    await app.listen(0, '127.0.0.1');
    url = await app.getUrl();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health donne l’état de PostgreSQL, Redis et S3', async () => {
    const response = await fetch(`${url}/health`);
    expect(await response.json()).toEqual({
      status: 'ok',
      dependencies: { database: 'up', redis: 'up', storage: 'up' },
    });
    expect(response.status).toBe(200);
  });

  it('GET /health/live répond sans interroger les dépendances', async () => {
    const response = await fetch(`${url}/health/live`);
    expect(await response.json()).toEqual({ status: 'ok' });
  });
});
