import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { setupCors } from '../config/setup-cors.js';

/** Préfixe de l'API interne (DAT §8). `/health` reste à la racine pour les conteneurs. */
export const API_PREFIX = 'api/v1';

/** Réglages HTTP communs au démarrage réel et aux tests d'intégration. */
export function configureHttp(app: INestApplication): void {
  // Derrière Nginx (DAT §16) : l'adresse du client vient de X-Forwarded-For posé par le proxy
  (app as NestExpressApplication).set('trust proxy', 1);
  app.setGlobalPrefix(API_PREFIX, { exclude: ['health', 'health/live'] });
  app.use(cookieParser());
  setupCors(app);
}
