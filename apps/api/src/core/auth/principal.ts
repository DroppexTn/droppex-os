import type { ScopeContext } from '../scope/scope.js';
import type { PermissionMap } from './permission-level.js';

/** L'utilisateur authentifié de la requête, avec ses droits et ses périmètres (DAT §10). */
export interface Principal {
  userId: string;
  /** Famille de jetons de la connexion (déconnexion, révocation) */
  sessionId: string;
  audience: 'STAFF' | 'DRIVER' | 'MERCHANT' | 'OFFICE';
  permissions: PermissionMap;
  scope: ScopeContext;
}

/**
 * Port fourni par le module `identity` (le socle ne dépend d'aucun module, DAT §5) :
 * retrouve droits et périmètres d'un utilisateur à partir des informations du jeton.
 * `null` : compte désactivé, droits modifiés depuis l'émission du jeton, ou session révoquée.
 */
export interface PrincipalResolver {
  resolve(claims: AccessClaims): Promise<Principal | null>;
}

export const PRINCIPAL_RESOLVER = Symbol('PRINCIPAL_RESOLVER');

/** Contenu du jeton d'accès. */
export interface AccessClaims {
  userId: string;
  sessionId: string;
  /** Version d'autorisation de l'utilisateur à l'émission (`users.auth_version`) */
  authVersion: number;
}
