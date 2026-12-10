import { Inject, Injectable } from '@nestjs/common';
import { AuditService } from '../../../core/audit/audit.service.js';
import { CLOCK, type Clock } from '../../../core/clock/clock.js';
import { CryptoService } from '../../../core/crypto/crypto.service.js';
import { Transactional } from '../../../core/database/transactions.js';
import { DomainError, Errors } from '../../../core/errors/domain-error.js';
import { SettingsService } from '../../../core/settings/settings.service.js';
import { evaluatePassword, type PasswordWarning } from '../domain/password-policy.js';
import { IdentityRepository } from '../infrastructure/identity.repository.js';
import { PasswordHasher } from '../infrastructure/password-hasher.js';
import { IdentitySettings } from './identity.settings.js';
import { invalidCredentials } from './login.command.js';
import { LoginThrottle } from './login-throttle.js';
import { PrincipalCache } from './principal-cache.js';

/**
 * Changement de son propre mot de passe (DAT §10) : vérifie l'actuel, applique la politique, et
 * « coupe les sessions concernées » (toutes les sessions et jetons d'accès de l'utilisateur).
 * Décision n° 60 : un compte qui autorise les mots de passe faibles n'est bloqué que sous la longueur
 * `identity.weak_password_min_length` ; les autres violations sont renvoyées en avertissements.
 */
@Injectable()
export class ChangePasswordCommand {
  constructor(
    @Inject(IdentityRepository) private readonly repository: IdentityRepository,
    @Inject(PasswordHasher) private readonly hasher: PasswordHasher,
    @Inject(LoginThrottle) private readonly throttle: LoginThrottle,
    @Inject(PrincipalCache) private readonly cache: PrincipalCache,
    @Inject(CryptoService) private readonly crypto: CryptoService,
    @Inject(SettingsService) private readonly settings: SettingsService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<{ passwordWarnings: PasswordWarning[] }> {
    const user = await this.repository.findWithRights(userId);
    if (!user || user.status !== 'ACTIVE') throw Errors.unauthenticated();

    // Mêmes freins que la connexion : on ne peut pas deviner le mot de passe actuel par cette route
    const throttleKey = this.crypto.hmac(`user:${userId}`);
    await this.throttle.checkNotLocked(throttleKey);
    if (!(await this.hasher.verify(user.passwordHash, currentPassword))) {
      await this.throttle.recordFailure(throttleKey);
      throw invalidCredentials();
    }
    await this.throttle.reset(throttleKey);

    const { violations, warnings } = evaluatePassword(newPassword, {
      weakAllowed: user.weakPasswordAllowed,
      minLength: await this.settings.get(IdentitySettings.passwordMinLength),
      weakMinLength: await this.settings.get(IdentitySettings.weakPasswordMinLength),
      identifiers: [user.email, user.phone],
    });
    if (newPassword === currentPassword) violations.push('SAME_AS_CURRENT');
    if (violations.length > 0) {
      throw new DomainError(
        'PASSWORD_POLICY_VIOLATED',
        422,
        'Mot de passe refusé',
        violations.map((violation) => ({
          path: 'newPassword',
          code: violation,
          message: violation,
        })),
      );
    }

    const families = await this.apply(
      userId,
      await this.hasher.hash(newPassword),
      warnings.length > 0,
    );
    await this.cache.invalidate(userId);
    await this.cache.markFamiliesRevoked(families);
    return { passwordWarnings: warnings };
  }

  @Transactional()
  private async apply(
    userId: string,
    passwordHash: string,
    weakPassword: boolean,
  ): Promise<string[]> {
    const now = this.clock.now();
    const families = await this.repository.activeFamilies(userId);
    await this.repository.updatePassword(userId, passwordHash, now);
    await this.repository.revokeAllSessions(userId, now);
    // Jamais le mot de passe ni son empreinte dans l'audit (DAT §11)
    await this.audit.record({
      action: 'identity.user.password_changed',
      targetType: 'user',
      targetId: userId,
      ...(weakPassword && { after: { weakPassword: true } }),
    });
    return families;
  }
}
