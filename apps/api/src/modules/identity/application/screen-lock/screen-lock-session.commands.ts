import { Inject, Injectable } from '@nestjs/common';
import type { Principal } from '../../../../core/auth/principal.js';
import { AuditService } from '../../../../core/audit/audit.service.js';
import { CLOCK, type Clock } from '../../../../core/clock/clock.js';
import { Transactional } from '../../../../core/database/transactions.js';
import { Errors } from '../../../../core/errors/domain-error.js';
import { SettingsService } from '../../../../core/settings/settings.service.js';
import { IdentityRepository } from '../../infrastructure/identity.repository.js';
import { PasswordHasher } from '../../infrastructure/password-hasher.js';
import { IdentitySettings } from '../identity.settings.js';
import { PrincipalCache } from '../principal-cache.js';
import { ScreenLockErrors } from './screen-lock.errors.js';
import { ScreenLockStore } from './screen-lock.store.js';

/**
 * Verrouiller et déverrouiller l'écran (décision n° 101). Le verrou ne touche ni le jeton ni la
 * session ; seul l'excès de PIN faux (`identity.screen_lock_max_attempts`) ferme la session.
 */
@Injectable()
export class ScreenLockSessionCommands {
  constructor(
    @Inject(IdentityRepository) private readonly repository: IdentityRepository,
    @Inject(PasswordHasher) private readonly hasher: PasswordHasher,
    @Inject(ScreenLockStore) private readonly store: ScreenLockStore,
    @Inject(PrincipalCache) private readonly cache: PrincipalCache,
    @Inject(SettingsService) private readonly settings: SettingsService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** `POST /me/screen-lock/lock` : note la session verrouillée. */
  async lock(principal: Principal): Promise<void> {
    const user = await this.repository.findWithRights(principal.userId);
    if (!user) throw Errors.unauthenticated();
    if (!user.screenLockEnabled) throw ScreenLockErrors.notEnabled();
    await this.store.lock(principal.sessionId);
  }

  /**
   * `POST /me/screen-lock/unlock`. L'essai est compté **avant** la vérification : des essais envoyés en
   * parallèle ne dépassent jamais le maximum. Au dernier PIN faux, la famille de jetons est révoquée.
   */
  async unlock(principal: Principal, pin: string): Promise<void> {
    const user = await this.repository.findWithRights(principal.userId);
    if (!user) throw Errors.unauthenticated();
    // Verrouillage coupé entre-temps (autre onglet, autre appareil) : plus rien à vérifier
    if (!user.screenLockEnabled || !user.pinHash) {
      await this.store.unlock(principal.sessionId);
      return;
    }
    const max = await this.settings.get(IdentitySettings.screenLockMaxAttempts);
    const attempts = await this.repository.countPinAttempt(user.id);
    if (attempts <= max && (await this.hasher.verify(user.pinHash, pin))) {
      await this.repository.resetPinAttempts(user.id);
      await this.store.unlock(principal.sessionId);
      return;
    }
    if (attempts < max) throw ScreenLockErrors.pinInvalid(max - attempts);
    await this.signOut(user.id, principal.sessionId);
    await this.cache.markFamiliesRevoked([principal.sessionId]);
    await this.store.unlock(principal.sessionId);
    throw ScreenLockErrors.attemptsExceeded();
  }

  /**
   * Le compteur n'est **pas** remis à zéro ici : des essais partis en même temps restent au-delà du
   * maximum et ferment aussi leur session sans vérifier le PIN. Il l'est à la connexion suivante.
   */
  @Transactional()
  private async signOut(userId: string, familyId: string): Promise<void> {
    await this.repository.revokeFamily(familyId, this.clock.now());
    await this.audit.record({
      action: 'identity.session.screen_lock_signed_out',
      targetType: 'user',
      targetId: userId,
    });
  }
}
