import { Inject, Injectable } from '@nestjs/common';
import type { Principal } from '../../../core/auth/principal.js';
import { Errors } from '../../../core/errors/domain-error.js';
import {
  CLIENT_ACCOUNT_SUMMARY,
  type ClientAccountSummaryReader,
} from '../../../core/scope/client-account-summary.js';
import { SettingsService } from '../../../core/settings/settings.service.js';
import type { MeDto } from '../api/identity.schemas.js';
import { IdentityRepository } from '../infrastructure/identity.repository.js';
import { IdentitySettings } from './identity.settings.js';
import { ScreenLockStore } from './screen-lock/screen-lock.store.js';
import { requiresMfa } from './login.command.js';
import { SCREEN_LOCK_IDLE_MINUTES, type ScreenLockIdleMinutes } from '../domain/pin-policy.js';

/** Délai enregistré (contrainte CHECK en base) ramené aux valeurs proposées. */
const idleMinutesOf = (value: number | null): ScreenLockIdleMinutes | null =>
  SCREEN_LOCK_IDLE_MINUTES.find((minutes) => minutes === value) ?? null;

/**
 * `GET /me` (DAT §8) : profil, droits et périmètres ; pour un marchand, son compte client (raison
 * sociale et offre) lu par le port `CLIENT_ACCOUNT_SUMMARY` fourni par `accounts`.
 */
@Injectable()
export class MeQuery {
  constructor(
    @Inject(IdentityRepository) private readonly repository: IdentityRepository,
    @Inject(SettingsService) private readonly settings: SettingsService,
    @Inject(ScreenLockStore) private readonly screenLock: ScreenLockStore,
    @Inject(CLIENT_ACCOUNT_SUMMARY) private readonly clientAccounts: ClientAccountSummaryReader,
  ) {}

  async execute(principal: Principal): Promise<MeDto> {
    const user = await this.repository.findWithRights(principal.userId);
    if (!user) throw Errors.unauthenticated();
    const recommendedLength = await this.settings.get(IdentitySettings.passwordMinLength);
    // Un marchand (propriétaire ou équipe) tient son compte client de son périmètre ACCOUNT
    const accountId = user.audience === 'MERCHANT' ? principal.scope.accountIds[0] : undefined;
    const account = accountId
      ? await this.clientAccounts.findClientAccountSummary(accountId)
      : null;
    return {
      account,
      id: user.id,
      audience: user.audience,
      displayName: user.displayName,
      email: user.email,
      phone: user.phone,
      mfaRequired: requiresMfa(user),
      passwordPolicy: {
        minLength: user.weakPasswordAllowed
          ? await this.settings.get(IdentitySettings.weakPasswordMinLength)
          : recommendedLength,
        recommendedLength,
        weakAllowed: user.weakPasswordAllowed,
      },
      locale: user.locale,
      // Décision n° 101 : verrouillage réglé par la personne, état propre à cette session
      screenLock: {
        enabled: user.screenLockEnabled,
        idleMinutes: user.screenLockEnabled ? idleMinutesOf(user.screenLockIdleMinutes) : null,
        locked: user.screenLockEnabled && (await this.screenLock.isLocked(principal.sessionId)),
      },
      roles: user.roles.map((ur) => ({ code: ur.role.code, name: ur.role.name })),
      permissions: { ...principal.permissions },
      scope: {
        ...principal.scope,
        branchIds: [...principal.scope.branchIds],
        accountIds: [...principal.scope.accountIds],
        subAccountIds: [...principal.scope.subAccountIds],
        warehouseIds: [...principal.scope.warehouseIds],
        officeIds: [...principal.scope.officeIds],
      },
    };
  }
}
