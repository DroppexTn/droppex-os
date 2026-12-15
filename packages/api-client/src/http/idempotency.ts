import { isApiProblem } from './problem';

/** En-tête anti-doublon (DAT §8, §12) : la même clé renvoie la première réponse du serveur. */
export const IDEMPOTENCY_HEADER = 'Idempotency-Key';

/**
 * Nouvelle clé (UUID v4). `crypto.getRandomValues` plutôt que `randomUUID`, absent d'une page
 * servie en HTTP simple hors `localhost`.
 */
export function newIdempotencyKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Options d'appel d'une fonction générée avec la clé : `accountsCreate(body, idempotent(key))`. */
export function idempotent(key: string): RequestInit {
  return { headers: { [IDEMPOTENCY_HEADER]: key } };
}

/**
 * Issue inconnue : la requête a pu être exécutée sans que la réponse arrive (réseau coupé, panne
 * 5xx) ou elle l'est encore (`IDEMPOTENCY_REQUEST_IN_PROGRESS`). La tentative suivante garde la
 * même clé. Après toute autre réponse, la clé est remplacée.
 */
export function isOutcomeUnknown(error: unknown): boolean {
  return (
    isApiProblem(error) &&
    (error.status === 0 || error.status >= 500 || error.code === 'IDEMPOTENCY_REQUEST_IN_PROGRESS')
  );
}

/**
 * Clé d'une action d'écran, gardée d'une tentative à l'autre tant que l'issue est inconnue : un
 * double envoi ou une reprise après une coupure n'exécute l'action qu'une fois. Une par formulaire
 * (`useState(() => new IdempotencyAttempt())`).
 */
export class IdempotencyAttempt {
  private current: string | null = null;

  /** Clé de la tentative en cours, créée au premier appel. */
  key(): string {
    this.current ??= newIdempotencyKey();
    return this.current;
  }

  /** Après la réponse : sans erreur ou après une réponse définitive, la prochaine tentative aura une nouvelle clé. */
  settle(error?: unknown): void {
    if (error === undefined || !isOutcomeUnknown(error)) this.current = null;
  }
}
