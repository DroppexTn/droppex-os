import { Inject, Injectable } from '@nestjs/common';
import type { Principal } from '../../../core/auth/principal.js';
import { Errors } from '../../../core/errors/domain-error.js';
import { SettingsService } from '../../../core/settings/settings.service.js';
import type { MeDto } from '../api/identity.schemas.js';
import { IdentityRepository } from '../infrastructure/identity.repository.js';
import { IdentitySettings } from './identity.settings.js';
import { requiresMfa } from './login.command.js';

/** `GET /me` (DAT §8) : profil, droits et périmètres. L'offre viendra avec `accounts` (étape 5). */
@Injectable()
export class MeQuery {
  constructor(
    @Inject(IdentityRepository) private readonly repository: IdentityRepository,
    @Inject(SettingsService) private readonly settings: SettingsService,
  ) {}

  async execute(principal: Principal): Promise<MeDto> {
    const user = await this.repository.findWithRights(principal.userId);
    if (!user) throw Errors.unauthenticated();
    const recommendedLength = await this.settings.get(IdentitySettings.passwordMinLength);
    return {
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
