import { useAdminRolesPasswordPolicy } from '@droppex/api-client';
import { isApiProblem } from '@droppex/api-client/http';

/**
 * Longueurs minimales des mots de passe (`GET /admin/password-policy`, décision n° 60) : la règle
 * normale et celle d'un compte qui autorise les mots de passe faibles. Lues sur le serveur.
 */
export function usePasswordPolicy() {
  return useAdminRolesPasswordPolicy({ query: { staleTime: 10 * 60_000 } }).data;
}

/** Raisons de refus qu'un compte aux mots de passe faibles accepterait (décision n° 60) */
const WEAK_CODES = new Set(['TOO_SHORT', 'TOO_COMMON', 'CONTAINS_IDENTIFIER']);

/** Le serveur a refusé le mot de passe pour une raison que la case « mots de passe faibles » lèverait */
export function isWeakPasswordRefusal(error: unknown): boolean {
  return (
    isApiProblem(error) &&
    error.errors.some(
      (e) => e.path === 'password' && e.code !== undefined && WEAK_CODES.has(e.code),
    )
  );
}

/** Codes des refus du mot de passe renvoyés par le serveur (`TOO_SHORT`, `TOO_COMMON`…) */
export function passwordViolations(error: unknown): string[] {
  if (!isApiProblem(error)) return [];
  return error.errors.flatMap((e) => (e.path === 'password' && e.code ? [e.code] : []));
}
