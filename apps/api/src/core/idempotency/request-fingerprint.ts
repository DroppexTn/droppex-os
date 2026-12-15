import { createHash } from 'node:crypto';

/** En-tête anti-doublon (DAT §8, §12). */
export const IDEMPOTENCY_HEADER = 'Idempotency-Key';
/** En-tête posé sur une réponse rejouée depuis l'enregistrement. */
export const IDEMPOTENT_REPLAYED_HEADER = 'Idempotent-Replayed';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Une clé est un UUID créé par le client (une par tentative d'action). */
export function isIdempotencyKey(value: string): boolean {
  return UUID_PATTERN.test(value);
}

/** Portée d'une clé : utilisateur, méthode et route (modèle de chemin, sans les identifiants). */
export function idempotencyScope(userId: string, method: string, route: string): string {
  return `${userId}:${method.toUpperCase()}:${route}`;
}

/** JSON aux clés triées : le même contenu donne toujours le même texte, quel que soit l'ordre reçu. */
export function canonicalJson(value: unknown): string {
  if (value === undefined) return 'null';
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
}

/** Empreinte SHA-256 de la requête : chemin réel, paramètres et corps. */
export function requestHash(request: { path: string; query: unknown; body: unknown }): string {
  return createHash('sha256')
    .update(canonicalJson({ path: request.path, query: request.query ?? {}, body: request.body }))
    .digest('hex');
}
