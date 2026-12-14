import type { INestApplication } from '@nestjs/common';
import { ENV } from './config.module.js';
import type { Env } from './env.js';

/**
 * Liste des sites web autorisés à appeler l'API depuis le navigateur (DAT §11 « En-têtes »).
 * Mêmes origines que le temps réel : `WEB_ORIGINS`. L'application Livreur n'est pas concernée (pas de CORS hors navigateur).
 */
export function setupCors(app: INestApplication): void {
  const env = app.get<Env>(ENV);
  // credentials : le cookie du jeton de renouvellement (DAT §10) n'est envoyé qu'à ces origines
  app.enableCors({ origin: env.WEB_ORIGINS, credentials: true });
}
