// Écrit la description OpenAPI de l'API dans packages/api-client/openapi.json, source unique du
// client généré par Orval (DAT §13, §17) : `pnpm --filter @droppex/api openapi:export`.
// Démarre l'application sans écouter de port ; demande les services de développement (`pnpm infra:up`).
import 'reflect-metadata';
import { writeFileSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import { ApiModule } from '../api.module.js';
import { buildOpenApiDocument, serializeOpenApi } from '../core/docs/setup-docs.js';
import { configureHttp } from '../core/http/configure-http.js';

const target = new URL('../../../../packages/api-client/openapi.json', import.meta.url);

const app = await NestFactory.create(ApiModule, { logger: ['error'] });
try {
  configureHttp(app);
  writeFileSync(target, serializeOpenApi(buildOpenApiDocument(app)));
  console.log('openapi : packages/api-client/openapi.json');
} finally {
  await app.close();
}
