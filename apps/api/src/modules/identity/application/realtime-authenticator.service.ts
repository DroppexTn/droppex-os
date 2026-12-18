import { Inject, Injectable } from '@nestjs/common';
import type { Socket } from 'socket.io';
import { TokenService } from '../../../core/auth/token.service.js';
import type {
  RealtimeAuthenticator,
  RealtimeIdentity,
} from '../../../core/realtime/realtime-authenticator.js';
import { rooms } from '../../../core/realtime/rooms.js';
import { PrincipalResolverService } from './principal-resolver.service.js';

/**
 * Authentification des connexions Socket.IO (DAT §9) : le jeton d'accès est passé dans
 * `auth.token` ; le serveur attribue les salles d'après les périmètres, le client n'en choisit aucune.
 * Salles attribuées : `user:{id}`, une salle `branch:{id}` par agence du périmètre et une salle
 * `account:{id}` par compte client du périmètre (marchand et son équipe, DAT §9). Les autres salles
 * (sous-compte, Office, livreur, SAV, direction) viendront avec leurs modules.
 */
@Injectable()
export class IdentityRealtimeAuthenticator implements RealtimeAuthenticator {
  constructor(
    @Inject(TokenService) private readonly tokens: TokenService,
    @Inject(PrincipalResolverService) private readonly resolver: PrincipalResolverService,
  ) {}

  async authenticate(handshake: Socket['handshake']): Promise<RealtimeIdentity | null> {
    const token = (handshake.auth as { token?: unknown } | undefined)?.token;
    if (typeof token !== 'string') return null;
    const claims = await this.tokens.verifyAccess(token);
    const principal = claims ? await this.resolver.resolve(claims) : null;
    if (!principal) return null;
    return {
      rooms: [
        rooms.user(principal.userId),
        ...principal.scope.branchIds.map(rooms.branch),
        ...principal.scope.accountIds.map(rooms.account),
      ],
    };
  }
}
