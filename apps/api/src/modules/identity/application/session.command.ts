import { Inject, Injectable } from '@nestjs/common';
import { AuditService } from '../../../core/audit/audit.service.js';
import { CLOCK, type Clock } from '../../../core/clock/clock.js';
import { CryptoService } from '../../../core/crypto/crypto.service.js';
import { Transactional } from '../../../core/database/transactions.js';
import { DomainError } from '../../../core/errors/domain-error.js';
import { audienceAllowed } from '../domain/client-apps.js';
import { decideRefresh } from '../domain/refresh-rotation.js';
import { staffOnly } from './client-access.js';
import { IdentityRepository } from '../infrastructure/identity.repository.js';
import { PrincipalCache } from './principal-cache.js';
import { type ClientInfo, type IssuedTokens, SessionIssuer } from './session-issuer.js';

const sessionInvalid = () =>
  new DomainError('SESSION_INVALID', 401, 'Session expirée, se reconnecter');

/**
 * Renouvellement et fin de session (DAT §10 « Jetons ») : le jeton de renouvellement change à chaque
 * usage ; la réutilisation d'un ancien jeton révoque toute la session (signe de vol).
 */
@Injectable()
export class SessionCommand {
  constructor(
    @Inject(IdentityRepository) private readonly repository: IdentityRepository,
    @Inject(SessionIssuer) private readonly issuer: SessionIssuer,
    @Inject(PrincipalCache) private readonly cache: PrincipalCache,
    @Inject(CryptoService) private readonly crypto: CryptoService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async refresh(refreshToken: string | undefined, client: ClientInfo): Promise<IssuedTokens> {
    if (!refreshToken) throw sessionInvalid();
    const outcome = await this.rotate(refreshToken, client);
    if (outcome.kind === 'reused') {
      // Après validation de la révocation : jetons d'accès de la famille refusés aussitôt
      await this.cache.markFamiliesRevoked([outcome.familyId]);
      throw new DomainError('SESSION_REVOKED', 401, 'Session révoquée, se reconnecter');
    }
    if (outcome.kind === 'forbidden') {
      await this.cache.markFamiliesRevoked([outcome.familyId]);
      throw staffOnly();
    }
    if (outcome.kind === 'rejected') throw sessionInvalid();
    return outcome.tokens;
  }

  /** Déconnexion : toute la famille de jetons de cette connexion. */
  async logout(userId: string, familyId: string): Promise<void> {
    await this.revokeFamily(userId, familyId);
    await this.cache.markFamiliesRevoked([familyId]);
  }

  @Transactional()
  private async rotate(
    refreshToken: string,
    client: ClientInfo,
  ): Promise<
    | { kind: 'rotated'; tokens: IssuedTokens }
    | { kind: 'reused'; familyId: string }
    | { kind: 'forbidden'; familyId: string }
    | { kind: 'rejected' }
  > {
    const now = this.clock.now();
    const session = await this.repository.findSessionByHash(this.crypto.hmac(refreshToken));
    const decision = decideRefresh(session, now);
    if (decision === 'REJECT' || !session) return { kind: 'rejected' };

    // Échange atomique : une requête concurrente avec le même jeton est traitée comme une réutilisation
    if (decision === 'REUSE_DETECTED' || !(await this.repository.markRotated(session.id, now))) {
      await this.repository.revokeFamily(session.familyId, now);
      await this.audit.record({
        action: 'identity.session.reuse_detected',
        targetType: 'user',
        targetId: session.userId,
        actorUserId: session.userId,
      });
      return { kind: 'reused', familyId: session.familyId };
    }

    const user = await this.repository.findWithRights(session.userId);
    if (!user || user.status !== 'ACTIVE') {
      await this.repository.revokeFamily(session.familyId, now);
      return { kind: 'rejected' };
    }
    // Décision n° 52 : un jeton d'un autre public présenté au back-office coupe la session
    if (!audienceAllowed(client.app, user.audience)) {
      await this.repository.revokeFamily(session.familyId, now);
      return { kind: 'forbidden', familyId: session.familyId };
    }
    const tokens = await this.issuer.issue(
      user,
      { familyId: session.familyId, expiresAt: session.expiresAt },
      client,
    );
    return { kind: 'rotated', tokens };
  }

  @Transactional()
  private async revokeFamily(userId: string, familyId: string): Promise<void> {
    await this.repository.revokeFamily(familyId, this.clock.now());
    await this.audit.record({
      action: 'identity.user.logged_out',
      targetType: 'user',
      targetId: userId,
    });
  }
}
