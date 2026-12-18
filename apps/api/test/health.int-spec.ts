// Test d'intégration : demande les services de développement (`pnpm infra:up`).
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ApiModule } from '../src/api.module.js';
import { setupCors } from '../src/core/config/setup-cors.js';
import { setupDocs } from '../src/core/docs/setup-docs.js';
import { configureHttp } from '../src/core/http/configure-http.js';

describe('santé de l’API avec les vrais services', () => {
  let app: INestApplication;
  let url: string;

  beforeAll(async () => {
    app = await NestFactory.create(ApiModule, { logger: false });
    setupCors(app);
    configureHttp(app);
    setupDocs(app);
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

  describe('CORS (DAT §11) : origines de WEB_ORIGINS', () => {
    it('autorise le portail et le back-office de développement', async () => {
      for (const origin of ['http://localhost:5173', 'http://localhost:5174']) {
        const response = await fetch(`${url}/health/live`, { headers: { Origin: origin } });
        expect(response.headers.get('access-control-allow-origin')).toBe(origin);
      }
    });

    it('n’autorise pas un autre site', async () => {
      const response = await fetch(`${url}/health/live`, {
        headers: { Origin: 'https://exemple.test' },
      });
      expect(response.headers.get('access-control-allow-origin')).toBeNull();
    });
  });

  describe('documentation OpenAPI', () => {
    it('GET /docs-json décrit /health et /health/live', async () => {
      const response = await fetch(`${url}/docs-json`);
      expect(response.status).toBe(200);
      const doc = await response.json();
      expect(doc.openapi).toMatch(/^3./);
      expect(Object.keys(doc.paths)).toEqual(expect.arrayContaining(['/health', '/health/live']));
    });

    it('le schéma de réponse de /health vient de Zod', async () => {
      const doc = await (await fetch(`${url}/docs-json`)).json();
      const schema = doc.paths['/health'].get.responses['200'].content['application/json'].schema;
      expect(schema.required).toEqual(expect.arrayContaining(['status', 'dependencies']));
      expect(schema.properties.dependencies.additionalProperties.enum).toEqual(['up', 'down']);
      expect(doc.paths['/health'].get.responses['503']).toBeDefined();
    });

    it('chaque route qui reçoit un corps le décrit (schéma Zod d’entrée)', async () => {
      const doc = await (await fetch(`${url}/docs-json`)).json();
      const body = (path: string, method: string) =>
        doc.paths[path][method].requestBody as
          | { required?: boolean; content: Record<string, { schema: Record<string, unknown> }> }
          | undefined;
      const login = body('/api/v1/auth/login', 'post');
      expect(login?.required).toBe(true);
      expect(login?.content['application/json']?.schema).toMatchObject({
        required: ['identifier', 'password'],
        additionalProperties: false,
      });
      expect(
        body('/api/v1/auth/mfa/verify', 'post')?.content['application/json']?.schema,
      ).toMatchObject({ required: ['challengeToken', 'code'] });
      // Corps facultatif (`.default({})`) : le web envoie le cookie, le mobile le jeton
      expect(body('/api/v1/auth/refresh', 'post')?.required).toBe(false);
      // Administration des accès (décision n° 50)
      expect(
        body('/api/v1/admin/users', 'post')?.content['application/json']?.schema,
      ).toMatchObject({
        required: expect.arrayContaining([
          'audience',
          'displayName',
          'credentialsDelivery',
          'roleIds',
        ]),
      });
      expect(
        body('/api/v1/admin/roles/{id}', 'patch')?.content['application/json']?.schema,
      ).toMatchObject({ required: ['version'], additionalProperties: false });
      // Aucun corps sans schéma : toute route POST, PUT ou PATCH qui en reçoit un le décrit
      for (const [path, operations] of Object.entries(doc.paths) as [string, object][]) {
        for (const [method, operation] of Object.entries(operations) as [
          string,
          { requestBody?: { content: Record<string, { schema?: unknown }> } },
        ][]) {
          if (!operation.requestBody) continue;
          // Envoi de fichier (décision n° 89) : formulaire multipart, décrit lui aussi
          const schema = (
            operation.requestBody.content['application/json'] ??
            operation.requestBody.content['multipart/form-data']
          )?.schema;
          expect(schema, `${method.toUpperCase()} ${path}`).toHaveProperty('type', 'object');
        }
      }
    });

    it('les paramètres de requête sont décrits un par un', async () => {
      const doc = await (await fetch(`${url}/docs-json`)).json();
      const params = (path: string) =>
        (doc.paths[path].get.parameters as { name: string; in: string; required: boolean }[])
          .filter((p) => p.in === 'query')
          .map((p) => [p.name, p.required]);
      expect(params('/api/v1/circuits')).toEqual([['branchId', false]]);
      expect(params('/api/v1/geo/delegations')).toEqual(
        expect.arrayContaining([
          ['q', true],
          ['governorateCode', false],
        ]),
      );
      expect(params('/api/v1/admin/users')).toEqual(
        expect.arrayContaining([
          ['q', false],
          // Pages numérotées (décision n° 96)
          ['page', false],
          ['pageSize', false],
        ]),
      );
    });

    it('GET /docs sert la page Swagger', async () => {
      const response = await fetch(`${url}/docs`);
      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toContain('text/html');
    });
  });
});
