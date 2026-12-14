import { setupServer } from 'msw/node';
import { API_URL } from '@/shared/config';

/** Faux serveur de l'API pour les tests : chaque test déclare ses réponses (`server.use(...)`). */
export const server = setupServer();

/** Adresse complète d'une route de l'API (`/api/v1/...`) */
export function api(path: string): string {
  return `${API_URL}/api/v1${path}`;
}

/** Réponse d'erreur au format `application/problem+json` (DAT §8) */
export function problem(
  status: number,
  code: string,
  extra: Record<string, unknown> = {},
): Response {
  return new Response(
    JSON.stringify({ type: 'about:blank', status, code, title: code, ...extra }),
    {
      status,
      headers: { 'Content-Type': 'application/problem+json' },
    },
  );
}
