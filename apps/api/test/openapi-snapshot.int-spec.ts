// Test d'intégration : demande les services de développement (`pnpm infra:up`).
import { readFileSync } from 'node:fs';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ApiModule } from '../src/api.module.js';
import { buildOpenApiDocument, serializeOpenApi } from '../src/core/docs/setup-docs.js';
import { configureHttp } from '../src/core/http/configure-http.js';

const snapshot = new URL('../../../packages/api-client/openapi.json', import.meta.url);

describe('description OpenAPI exportée pour le client des sites (DAT §13)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await NestFactory.create(ApiModule, { logger: false });
    configureHttp(app);
  });

  afterAll(async () => {
    await app.close();
  });

  it('packages/api-client/openapi.json est à jour (sinon : pnpm --filter @droppex/api openapi:export)', () => {
    expect(readFileSync(snapshot, 'utf8')).toBe(serializeOpenApi(buildOpenApiDocument(app)));
  });
});
