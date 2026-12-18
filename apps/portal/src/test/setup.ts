import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, vi } from 'vitest';
import { queryClient } from '@/shared/api/query-client';
import { setupApiClient } from '@/shared/auth/session';
import { setSession } from '@/shared/auth/session-store';
import { installZodMessages } from '@/shared/forms/zod-messages';
import { changeLanguage } from '@/shared/i18n';
import { server } from './server';

// Pas de connexion temps réel dans les tests
vi.mock('@/shared/realtime', () => ({
  realtime: { io: { on: vi.fn() }, on: vi.fn(), off: vi.fn(), connected: false },
  connectRealtime: vi.fn(),
  updateRealtimeToken: vi.fn(),
  disconnectRealtime: vi.fn(),
}));

// jsdom n'a pas ces API, utilisées par Radix et les écrans
window.matchMedia ??= ((query: string) => ({
  matches: false,
  media: query,
  onchange: null,
  addListener: () => undefined,
  removeListener: () => undefined,
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
  dispatchEvent: () => false,
})) as typeof window.matchMedia;
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
Element.prototype.scrollIntoView ??= () => undefined;
document.elementFromPoint ??= () => null;
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.releasePointerCapture ??= () => undefined;
// Aperçus d'images (`BlobImage`) et téléchargements (`saveBlob`)
URL.createObjectURL ??= () => 'blob:test';
URL.revokeObjectURL ??= () => undefined;

setupApiClient();
installZodMessages();

beforeAll(async () => {
  server.listen({ onUnhandledFrame: 'error' });
  await changeLanguage('fr');
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
  queryClient.clear();
  setSession({ status: 'anonymous', accessToken: null, notice: null });
});
afterAll(() => server.close());
