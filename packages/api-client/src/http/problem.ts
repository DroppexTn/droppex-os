/** Erreur de champ renvoyée dans `errors[]` d'une réponse problem+json (DAT §8). */
export interface ProblemFieldError {
  /** Chemin du champ (`newPassword`, `permissions.ops.dock`), vide pour une erreur globale */
  path: string;
  /** Code Zod, violation de mot de passe ou code métier (`EXCEEDS_OWN_LEVEL`) */
  code?: string;
  message: string;
}

/** Codes produits par le client lui-même (traduits dans `errors:codes`). */
export const CLIENT_ERROR_CODES = ['NETWORK_ERROR', 'UNKNOWN'] as const;

/**
 * Code d'une réponse sans problem+json, d'après son statut : un proxy devant l'API (Nginx) peut
 * refuser une requête trop lourde (413) ou d'un type refusé (415) avec une page HTML. Mêmes codes
 * que le serveur (`problem-details.filter.ts`).
 */
const CODE_BY_STATUS: Record<number, string> = {
  413: 'PAYLOAD_TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA_TYPE',
};

/**
 * Erreur d'appel à l'API au format `application/problem+json` : le `code` est stable et sert à
 * traduire le message (`errors:codes.<code>`) ; le `title` est déjà traduit par le serveur.
 */
export class ApiProblem extends Error {
  override readonly name = 'ApiProblem';

  readonly status: number;
  readonly code: string;
  /** Titre déjà traduit par le serveur (`Accept-Language`) */
  readonly title: string;
  readonly errors: ProblemFieldError[];
  /** Secondes d'attente demandées par `Retry-After` (429), sinon null */
  readonly retryAfter: number | null;
  readonly detail?: string;
  /** Membres d'extension (RFC 9457 §3.2), ex. `remainingAttempts` (décision n° 101) */
  readonly extensions: Readonly<Record<string, unknown>>;

  constructor(
    status: number,
    code: string,
    title: string,
    errors: ProblemFieldError[] = [],
    retryAfter: number | null = null,
    detail?: string,
    extensions: Record<string, unknown> = {},
  ) {
    super(`${status} ${code}`);
    this.status = status;
    this.code = code;
    this.title = title;
    this.errors = errors;
    this.retryAfter = retryAfter;
    this.detail = detail;
    this.extensions = extensions;
  }

  /** Extension numérique, ou null si absente ou d'un autre type. */
  numberExtension(name: string): number | null {
    const value = this.extensions[name];
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  }

  /** Lit une réponse en erreur ; un corps illisible donne le code du statut (413, 415), sinon `UNKNOWN`. */
  static async fromResponse(response: Response): Promise<ApiProblem> {
    const retryAfter = parseRetryAfter(response.headers.get('retry-after'));
    const body: unknown = await response.json().catch(() => null);
    if (body && typeof body === 'object' && typeof (body as { code?: unknown }).code === 'string') {
      const problem = body as {
        code: string;
        title?: string;
        detail?: string;
        errors?: ProblemFieldError[];
      };
      const {
        type: _type,
        title: _title,
        status: _status,
        code: _code,
        detail: _detail,
        instance: _instance,
        errors: _errors,
        ...extensions
      } = body as Record<string, unknown>;
      return new ApiProblem(
        response.status,
        problem.code,
        problem.title ?? '',
        Array.isArray(problem.errors) ? problem.errors : [],
        retryAfter,
        problem.detail,
        extensions,
      );
    }
    const code = CODE_BY_STATUS[response.status] ?? 'UNKNOWN';
    return new ApiProblem(response.status, code, response.statusText, [], retryAfter);
  }

  /** Serveur injoignable (réseau coupé, CORS, serveur arrêté). */
  static network(): ApiProblem {
    return new ApiProblem(0, 'NETWORK_ERROR', '');
  }
}

export function isApiProblem(error: unknown): error is ApiProblem {
  return error instanceof ApiProblem;
}

/** `Retry-After` en secondes ou en date HTTP. */
export function parseRetryAfter(value: string | null, now: number = Date.now()): number | null {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, Math.ceil(seconds));
  const date = Date.parse(value);
  return Number.isNaN(date) ? null : Math.max(0, Math.ceil((date - now) / 1000));
}
