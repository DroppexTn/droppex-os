import { DomainError } from '../errors/domain-error.js';

/** Refus de l'anti-doublon (DAT §8, §12). */
export const IdempotencyErrors = {
  required: () =>
    new DomainError('IDEMPOTENCY_KEY_REQUIRED', 400, 'En-tête Idempotency-Key obligatoire'),
  invalid: () =>
    new DomainError('IDEMPOTENCY_KEY_INVALID', 400, 'Idempotency-Key doit être un UUID'),
  /** Même clé, autre contenu : jamais exécuté une seconde fois */
  reused: () =>
    new DomainError('IDEMPOTENCY_KEY_REUSED', 422, 'Cette clé a déjà servi pour une autre demande'),
  /** La première requête de cette clé n'est pas terminée */
  inProgress: () =>
    new DomainError(
      'IDEMPOTENCY_REQUEST_IN_PROGRESS',
      409,
      'Cette demande est déjà en cours de traitement',
    ),
} as const;
