import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'prisma/config';

// En développement, les variables viennent de infra/docker/.env (créé par `pnpm infra:up`).
// Une variable déjà définie dans l'environnement garde la priorité.
const devEnv = fileURLToPath(new URL('../../infra/docker/.env', import.meta.url));
if (existsSync(devEnv)) process.loadEnvFile(devEnv);

export default defineConfig({
  // Un fichier .prisma par module (DAT §6)
  schema: 'prisma/schema',
  migrations: { path: 'prisma/migrations' },
  // Vide possible : `prisma generate` n'a pas besoin de base
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
