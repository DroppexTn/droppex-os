import { Inject, Injectable } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import { AuditService } from '../../../core/audit/audit.service.js';
import { CryptoService } from '../../../core/crypto/crypto.service.js';
import { Transactional } from '../../../core/database/transactions.js';
import { DomainError } from '../../../core/errors/domain-error.js';
import { CONTEXT_KEYS } from '../../../core/request-context/request-context.js';
import { parseIdentifier } from '../domain/identifiers.js';
import { isMfaRequired } from '../domain/mfa-policy.js';
import { IdentityRepository, type UserWithRights } from '../infrastructure/identity.repository.js';
import { PasswordHasher } from '../infrastructure/password-hasher.js';
import { audienceAllowed } from '../domain/client-apps.js';
import { staffOnly } from './client-access.js';
import { LoginThrottle } from './login-throttle.js';
import { type MfaChallenge, MfaCommand } from './mfa.command.js';
import { type ClientInfo, type IssuedTokens, SessionIssuer } from './session-issuer.js';

export type LoginResult = ({ status: 'AUTHENTICATED' } & IssuedTokens) | MfaChallenge;

/** Même réponse pour un identifiant inconnu, un compte coupé ou un mauvais mot de passe. */
export const invalidCredentials = () =>
  new DomainError('AUTH_INVALID_CREDENTIALS', 401, 'Identifiant ou mot de passe incorrect');

/**
 * Connexion par e-mail ou téléphone + mot de passe (DAT §10 ; matricule : question n° 31).
 * Double authentification obligatoire pour les rôles marqués `mfa_required` (DAT §10) : code envoyé
 * par e-mail (décision n° 48).
 */
@Injectable()
export class LoginCommand {
  constructor(
    @Inject(IdentityRepository) private readonly repository: IdentityRepository,
    @Inject(PasswordHasher) private readonly hasher: PasswordHasher,
    @Inject(LoginThrottle) private readonly throttle: LoginThrottle,
    @Inject(SessionIssuer) private readonly sessions: SessionIssuer,
    @Inject(MfaCommand) private readonly mfa: MfaCommand,
    @Inject(CryptoService) private readonly crypto: CryptoService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(ClsService) private readonly cls: ClsService,
  ) {}

  async execute(rawIdentifier: string, password: string, client: ClientInfo): Promise<LoginResult> {
    await this.throttle.checkIp(this.cls.get<string | undefined>(CONTEXT_KEYS.ipHash));
    const identifier = parseIdentifier(rawIdentifier);
    const identifierHash = this.crypto.hmac(
      identifier ? `${identifier.kind}:${identifier.value}` : rawIdentifier,
    );
    await this.throttle.checkNotLocked(identifierHash);

    const user = identifier ? await this.repository.findByIdentifier(identifier) : null;
    const passwordOk = user
      ? await this.hasher.verify(user.passwordHash, password)
      : await this.hasher.verifyAgainstDummy(password);

    if (!user || !passwordOk || user.status !== 'ACTIVE') {
      await this.throttle.recordFailure(identifierHash);
      // Hors transaction : la trace reste même si la requête échoue (DAT §11)
      if (user) {
        await this.audit.record({
          action: 'identity.user.login_failed',
          targetType: 'user',
          targetId: user.id,
          actorUserId: user.id,
          after: { reason: passwordOk ? 'ACCOUNT_DISABLED' : 'BAD_PASSWORD' },
        });
      }
      throw invalidCredentials();
    }
    await this.throttle.reset(identifierHash);

    // Décision n° 52 : back-office réservé au personnel, refusé avant tout envoi de code
    if (!audienceAllowed(client.app, user.audience)) {
      await this.audit.record({
        action: 'identity.user.login_failed',
        targetType: 'user',
        targetId: user.id,
        actorUserId: user.id,
        after: { reason: 'AUDIENCE_NOT_ALLOWED', app: client.app },
      });
      throw staffOnly();
    }

    if (requiresMfa(user)) return this.mfa.start(user);
    return { status: 'AUTHENTICATED', ...(await this.start(user, client)) };
  }

  @Transactional()
  private start(user: UserWithRights, client: ClientInfo): Promise<IssuedTokens> {
    return this.sessions.startSession(user, client, 'password');
  }
}

/**
 * Double authentification exigée pour ce compte : selon ses rôles (DAT §10), sauf choix contraire fait à
 * la création (décision n° 49).
 */
export function requiresMfa(user: UserWithRights): boolean {
  return isMfaRequired(
    user.mfaPolicy,
    user.roles.some((ur) => ur.role.mfaRequired),
  );
}
