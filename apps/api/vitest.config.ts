import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const devEnv = fileURLToPath(new URL('../../infra/docker/.env', import.meta.url));
if (existsSync(devEnv)) process.loadEnvFile(devEnv);

export default defineConfig({
  test: { include: ['src/**/*.spec.ts', 'test/**/*.int-spec.ts'] },
});
