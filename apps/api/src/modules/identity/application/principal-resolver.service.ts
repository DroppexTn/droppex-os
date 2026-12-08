import { Inject, Injectable } from '@nestjs/common';
import type { AccessClaims, Principal, PrincipalResolver } from '../../../core/auth/principal.js';
import { PrincipalCache } from './principal-cache.js';

/**
 * Implémente le port `PRINCIPAL_RESOLVER` du socle (DAT §10) : à partir du jeton d'accès, retrouve
 * droits et périmètres. Refuse si la session est révoquée, le compte coupé, ou si les droits ont
 * changé depuis l'émission du jeton (« changer un mot de passe ou un rôle coupe les sessions »).
 */
@Injectable()
export class PrincipalResolverService implements PrincipalResolver {
  constructor(@Inject(PrincipalCache) private readonly cache: PrincipalCache) {}

  async resolve(claims: AccessClaims): Promise<Principal | null> {
    if (await this.cache.isFamilyRevoked(claims.sessionId)) return null;
    const rights = await this.cache.rights(claims.userId);
    if (!rights || rights.status !== 'ACTIVE' || rights.authVersion !== claims.authVersion)
      return null;
    return {
      userId: claims.userId,
      sessionId: claims.sessionId,
      audience: rights.audience,
      permissions: rights.permissions,
      scope: rights.scope,
    };
  }
}
