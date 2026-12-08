import { API_URL } from './config';

/**
 * Réponse de `GET /health` (apps/api/src/health/health.schemas.ts).
 * Provisoire : recopiée à la main tant que les formats partagés (packages/contracts, DAT §8, §17) n'existent pas.
 */
export interface DependencyReport {
  status: 'ok' | 'error';
  dependencies: Record<string, 'up' | 'down'>;
}

/** `reachable: false` : pas de réponse exploitable (API arrêtée, mauvaise adresse, pare-feu, délai dépassé). */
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
 * Contrôle technique du squelette : les écrans métier passeront par la file d'actions hors réseau (DAT §14).
 */
export async function fetchApiHealth(): Promise<ApiHealth> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${API_URL}/health`, { signal: controller.signal });
    const body: unknown = await response.json();
    return isReport(body) ? { reachable: true, report: body } : { reachable: false };
  } catch {
    return { reachable: false };
  } finally {
    clearTimeout(timer);
  }
}
