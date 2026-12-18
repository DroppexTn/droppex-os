import { Inject, Injectable } from '@nestjs/common';
import type { Principal } from '../../../../core/auth/principal.js';
import { AuditService } from '../../../../core/audit/audit.service.js';
import { Transactional } from '../../../../core/database/transactions.js';
import { Errors } from '../../../../core/errors/domain-error.js';
import type { ScreenLockIdleMinutes } from '../../domain/pin-policy.js';
import { IdentityRepository } from '../../infrastructure/identity.repository.js';
import { PasswordHasher } from '../../infrastructure/password-hasher.js';
import { CurrentPasswordCheck } from './current-password.check.js';
import { ScreenLockErrors } from './screen-lock.errors.js';
import { ScreenLockStore } from './screen-lock.store.js';

/**
 * Réglage du verrouillage de l'écran par la personne elle-même (décision n° 101), quel que soit son
 * public : activer ou changer le PIN, délai d'inactivité, désactiver. Désactivé par défaut. Jamais le PIN
 * ni son empreinte dans l'audit.
 */
@Injectable()
export class ScreenLockSettingsCommands {
  constructor(
    @Inject(IdentityRepository) private readonly repository: IdentityRepository,
    @Inject(PasswordHasher) private readonly hasher: PasswordHasher,
    @Inject(CurrentPasswordCheck) private readonly password: CurrentPasswordCheck,
    @Inject(ScreenLockStore) private readonly store: ScreenLockStore,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  /** `PUT /me/screen-lock` : choisit (ou remplace) le PIN et active le verrouillage. */
  async setPin(principal: Principal, currentPassword: string, pin: string): Promise<void> {
    const user = await this.activeUser(principal.userId);
    await this.password.verify(user, currentPassword);
    await this.applyPin(user.id, await this.hasher.hash(pin), user.screenLockEnabled);
  }

  /** `PATCH /me/screen-lock` : délai de verrouillage automatique (5, 15, 30 min ou jamais). */
  @Transactional()
  async updateIdle(principal: Principal, idleMinutes: ScreenLockIdleMinutes | null): Promise<void> {
    const user = await this.activeUser(principal.userId);
    if (!user.screenLockEnabled) throw ScreenLockErrors.notEnabled();
    if (user.screenLockIdleMinutes === idleMinutes) return;
    await this.repository.updateScreenLockIdle(user.id, idleMinutes);
    await this.audit.record({
      action: 'identity.user.screen_lock_updated',
      targetType: 'user',
      targetId: user.id,
      before: { idleMinutes: user.screenLockIdleMinutes },
      after: { idleMinutes },
    });
  }

  /** `POST /me/screen-lock/disable` : coupe le verrouillage ; le PIN est gardé (AV-06). */
  async disable(principal: Principal, currentPassword: string): Promise<void> {
    const user = await this.activeUser(principal.userId);
    await this.password.verify(user, currentPassword);
    if (user.screenLockEnabled) await this.applyDisable(user.id);
    await this.store.unlock(principal.sessionId);
  }

  @Transactional()
  private async applyPin(userId: string, pinHash: string, wasEnabled: boolean): Promise<void> {
    await this.repository.setPin(userId, pinHash);
    await this.audit.record({
      action: wasEnabled ? 'identity.user.pin_changed' : 'identity.user.screen_lock_enabled',
      targetType: 'user',
      targetId: userId,
    });
  }

  @Transactional()
  private async applyDisable(userId: string): Promise<void> {
    await this.repository.disableScreenLock(userId);
    await this.audit.record({
      action: 'identity.user.screen_lock_disabled',
      targetType: 'user',
      targetId: userId,
    });
  }

  private async activeUser(userId: string) {
    const user = await this.repository.findWithRights(userId);
    if (!user || user.status !== 'ACTIVE' || user.deletedAt) throw Errors.unauthenticated();
    return user;
  }
}
