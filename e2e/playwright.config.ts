import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { API_URL, WEB_PORT, WEB_URL } from './support/env.ts';

// Parcours du back-office dans Chromium (DAT §19), à trois tailles d'écran (guide UI/UX §5.2, §13).
// `pnpm e2e` demande `pnpm infra:up` (PostgreSQL, Redis, Mailpit) ; l'API et le site de test sont
// lancés ici, sur une base à part recréée à chaque fois (scripts/start-api.ts).
export default defineConfig({
  testDir: './tests',
  // Traces et captures d'échec hors du dossier synchronisé (OneDrive verrouille les fichiers en
  // cours d'écriture) ; le rapport HTML (`e2e:report`) les reprend.
  outputDir: join(tmpdir(), 'droppex-e2e', 'test-results'),
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 3,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: WEB_URL,
    locale: 'fr-FR',
    timezoneId: 'Africa/Tunis',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'tablet',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 768, height: 1024 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
      },
    },
    {
      name: 'mobile',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 375, height: 812 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: [
    {
      command: 'node scripts/start-api.ts',
      url: `${API_URL}/health/live`,
      timeout: 240_000,
      reuseExistingServer: false,
      stdout: 'ignore',
      stderr: 'pipe',
    },
    {
      // Site construit (comme en production) dans un dossier à part, servi par `vite preview`
      command: `pnpm --filter @droppex/backoffice exec vite build --outDir dist-e2e --emptyOutDir --logLevel warn && pnpm --filter @droppex/backoffice exec vite preview --outDir dist-e2e --port ${WEB_PORT} --strictPort`,
      url: WEB_URL,
      timeout: 180_000,
      reuseExistingServer: false,
      env: { VITE_API_URL: API_URL },
      stdout: 'ignore',
      stderr: 'pipe',
    },
  ],
});
