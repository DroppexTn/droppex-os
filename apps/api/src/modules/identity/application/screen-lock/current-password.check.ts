import { Inject, Injectable } from '@nestjs/common';
import { CryptoService } from '../../../../core/crypto/crypto.service.js';
import { DomainError } from '../../../../core/errors/domain-error.js';
import type { UserWithRights } from '../../infrastructure/identity.repository.js';
import { PasswordHasher } from '../../infrastructure/password-hasher.js';
import { LoginThrottle } from '../login-throttle.js';

/**
 * Mot de passe actuel exigé pour activer, changer ou couper le verrouillage (décision n° 101). Mêmes
 * freins que le changement de mot de passe (compteur partagé par utilisateur). Refus en **422** et non
 * 401 : le client lirait un 401 comme une session perdue et déconnecterait la personne.
 */
@Injectable()
export class CurrentPasswordCheck {
  constructor(
    @Inject(PasswordHasher) private readonly hasher: PasswordHasher,
    @Inject(LoginThrottle) private readonly throttle: LoginThrottle,
    @Inject(CryptoService) private readonly crypto: CryptoService,
  ) {}

  async verify(user: UserWithRights, currentPassword: string): Promise<void> {
    const throttleKey = this.crypto.hmac(`user:${user.id}`);
    await this.throttle.checkNotLocked(throttleKey);
    if (!(await this.hasher.verify(user.passwordHash, currentPassword))) {
      await this.throttle.recordFailure(throttleKey);
      throw new DomainError('CURRENT_PASSWORD_INVALID', 422, 'Mot de passe actuel incorrect', [
        {
          path: 'currentPassword',
          code: 'CURRENT_PASSWORD_INVALID',
          message: 'Mot de passe actuel incorrect',
        },
      ]);
    }
    await this.throttle.reset(throttleKey);
  }
}
