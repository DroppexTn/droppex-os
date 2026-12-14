import { readFileSync } from 'node:fs';
import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';

/** Chemin de la page Swagger ; la description JSON est servie sur `${DOCS_PATH}-json`. */
export const DOCS_PATH = 'docs';

const { version } = JSON.parse(
  readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'),
) as {
  version: string;
};

/**
 * Description OpenAPI générée depuis les schémas Zod des routes (DAT §8). Sert la page `/docs`
 * et l'export `pnpm --filter @droppex/api openapi:export` qui alimente `packages/api-client`.
 * L'application doit déjà avoir reçu `configureHttp` (préfixe `/api/v1`).
 */
export function buildOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('Droppex API')
    .setDescription('API interne de Droppex. Montants en millimes, heures en Africa/Tunis.')
    .setVersion(version)
    // Jeton d'accès renvoyé par POST /api/v1/auth/login (DAT §10)
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' })
    .build();
  return SwaggerModule.createDocument(app, config, { operationIdFactory });
}

/**
 * Nom d'opération stable et lisible (`adminUsersList`, `circuitsDelete`) : il devient le nom des
 * fonctions et des hooks générés par Orval (`useAdminUsersList`).
 */
export function operationIdFactory(controllerKey: string, methodKey: string): string {
  const resource = controllerKey.replace(/Controller$/, '');
  return (
    resource.charAt(0).toLowerCase() +
    resource.slice(1) +
    methodKey.charAt(0).toUpperCase() +
    methodKey.slice(1)
  );
}

/** Page OpenAPI publique dans tous les environnements : décision n° 5 de docs/open-questions.md. */
export function setupDocs(app: INestApplication): void {
  SwaggerModule.setup(DOCS_PATH, app, () => buildOpenApiDocument(app));
}

/** Copie aux clés triées : le fichier exporté ne change que si l'API change. */
export function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, sortKeysDeep((value as Record<string, unknown>)[key])]),
    );
  }
  return value;
}

/** Texte du fichier `packages/api-client/openapi.json` (clés triées, fin de ligne finale). */
export function serializeOpenApi(document: OpenAPIObject): string {
  return `${JSON.stringify(sortKeysDeep(document), null, 2)}\n`;
}
