import { API_URL } from './config';

/**
 * Réponse de `GET /health` (apps/api/src/health/health.schemas.ts).
 * Provisoire : recopiée à la main tant que les formats partagés (packages/contracts, client Orval, DAT §8, §17) n'existent pas.
 */
export interface DependencyReport {
  status: 'ok' | 'error';
  dependencies: Record<string, 'up' | 'down'>;
}

/** `unreachable` : pas de réponse exploitable (API arrêtée, mauvaise adresse, CORS refusé, délai dépassé). */
export type ApiHealth = { reachable: true; report: DependencyReport } | { reachable: false };

const TIMEOUT_MS = 5_000;

function isReport(value: unknown): value is DependencyReport {
  if (typeof value !== 'object' || value === null) return false;
  const { status, dependencies } = value as Partial<DependencyReport>;
  return (
    (status === 'ok' || status === 'error') &&
    typeof dependencies === 'object' &&
    dependencies !== null
  );
}

/**
 * Vérifie la communication avec l'API. 200 et 503 portent tous deux l'état des services.
 * Appel écrit à la main, provisoire : TanStack Query + client généré le remplaceront (DAT §13).
 */
export async function fetchApiHealth(signal?: AbortSignal): Promise<ApiHealth> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  try {
    const response = await fetch(`${API_URL}/health`, {
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    const body: unknown = await response.json();
    return isReport(body) ? { reachable: true, report: body } : { reachable: false };
  } catch (error) {
    if (signal?.aborted) throw error;
    return { reachable: false };
  }
}
