import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const devEnv = fileURLToPath(new URL('../../infra/docker/.env', import.meta.url));
if (existsSync(devEnv)) process.loadEnvFile(devEnv);

// Les tests d'intégration travaillent dans une base à part (`<base>_test`) : jamais sur les données de développement
if (process.env.DATABASE_URL && !process.env.DATABASE_URL_TEST_APPLIED) {
  const url = new URL(process.env.DATABASE_URL);
  url.pathname = `${url.pathname}_test`;
  process.env.DATABASE_URL = url.toString();
  process.env.DATABASE_URL_TEST_APPLIED = '1';
}

export default defineConfig({
  test: {
    projects: [
      { test: { name: 'unit', include: ['src/**/*.spec.ts'] } },
      {
        test: {
          name: 'int',
          include: ['test/**/*.int-spec.ts'],
          globalSetup: ['test/global-setup.ts'],
          // Une seule base partagée : fichiers l'un après l'autre
          fileParallelism: false,
          testTimeout: 20_000,
          hookTimeout: 60_000,
        },
      },
    ],
  },
});
