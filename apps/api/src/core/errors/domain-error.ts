/** Détail d'un champ invalide, renvoyé dans `errors[]` (sans jamais recopier la valeur reçue). */
export interface FieldProblem {
  path: string;
  /** Code stable du détail, traduit par les applications (code Zod, violation de mot de passe…) */
  code?: string;
  /** Libellé dans la langue de la requête (Accept-Language), à titre de secours */
  message: string;
}

/** Membres d'extension d'une réponse problem+json (RFC 9457 §3.2). */
export type ProblemExtensions = Readonly<Record<string, string | number | boolean>>;

/**
 * Erreur métier ou applicative avec un code stable en MAJUSCULES (DAT §6, §17).
 * Transformée en réponse `application/problem+json` par `ProblemDetailsFilter`.
 */
export class DomainError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    message?: string,
    readonly errors?: FieldProblem[],
    /** En-têtes à ajouter à la réponse (ex. `Retry-After` pour 429). */
    readonly headers?: Record<string, string>,
    /**
     * Membres d'extension du problème (RFC 9457 §3.2), ajoutés au corps : valeurs simples, jamais de
     * donnée personnelle (ex. `remainingAttempts`, décision n° 101).
     */
    readonly extensions?: ProblemExtensions,
  ) {
    super(message ?? code);
    this.name = 'DomainError';
  }
}

/** Codes transverses (DAT §8 : 400, 401, 403, 404 hors périmètre, 409, 422, 429). */
export const Errors = {
  validation: (errors: FieldProblem[]) =>
    new DomainError('VALIDATION_FAILED', 400, 'Requête invalide', errors),
  unauthenticated: () => new DomainError('AUTH_REQUIRED', 401, 'Authentification requise'),
  forbidden: () => new DomainError('PERMISSION_DENIED', 403, 'Droits insuffisants'),
  /** Objet absent **ou hors périmètre** : même réponse (DAT §10). */
  notFound: () => new DomainError('NOT_FOUND', 404, 'Introuvable'),
  versionConflict: () =>
    new DomainError(
      'VERSION_CONFLICT',
      409,
      'Modifié entre-temps par une autre personne, recharger la page',
    ),
  rateLimited: (retryAfterSeconds: number) =>
    new DomainError('RATE_LIMITED', 429, 'Trop de tentatives, réessayer plus tard', undefined, {
      'Retry-After': String(retryAfterSeconds),
    }),
} as const;
