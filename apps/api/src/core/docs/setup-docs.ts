import { readFileSync } from 'node:fs';
import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

/** Chemin de la page Swagger ; la description JSON est servie sur `${DOCS_PATH}-json`. */
export const DOCS_PATH = 'docs';

const { version } = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8')) as {
  version: string;
};

/**
 * Page OpenAPI générée depuis les schémas Zod des routes (DAT §8).
 * Publique dans tous les environnements : décision n° 5 de docs/open-questions.md.
 */
export function setupDocs(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('Droppex OS API')
    .setDescription('API interne de Droppex OS. Montants en millimes, heures en Africa/Tunis.')
    .setVersion(version)
    .build();
  SwaggerModule.setup(DOCS_PATH, app, () => SwaggerModule.createDocument(app, config));
}
