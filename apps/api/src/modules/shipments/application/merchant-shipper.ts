import { Inject, Injectable } from '@nestjs/common';
import type { Principal } from '../../../core/auth/principal.js';
import { DomainError } from '../../../core/errors/domain-error.js';
import { AccountsFacade, type ShippingProfile } from '../../accounts/public/accounts.facade.js';
import { ParcelErrors } from '../domain/parcel-errors.js';
import type { ParcelScope } from '../infrastructure/parcels.repository.js';

/** Profil d'expédition du marchand connecté et périmètre de ses lectures (DAT §10). */
export interface MerchantShipper {
  profile: ShippingProfile;
  scope: ParcelScope;
}

/**
 * Le compte client d'un marchand ou d'un membre de son équipe est celui de son périmètre `ACCOUNT`
 * (`404 ACCOUNT_NOT_FOUND` s'il n'en a pas ou s'il est supprimé), comme pour les boutiques et
 * l'équipe. L'affectation aux boutiques (périmètre `SUB_ACCOUNT`, DS-04 §3.1 ligne 9) ne retient
 * que les boutiques actives du compte : une boutique supprimée ne donne plus rien.
 */
@Injectable()
export class MerchantShipperResolver {
  constructor(@Inject(AccountsFacade) private readonly accounts: AccountsFacade) {}

  async resolve(actor: Principal): Promise<MerchantShipper> {
    const accountId = actor.scope.accountIds[0];
    const profile = accountId ? await this.accounts.getShippingProfile(accountId) : null;
    if (!profile) throw new DomainError('ACCOUNT_NOT_FOUND', 404, 'Compte client introuvable');
    return {
      profile,
      scope: {
        accountId: profile.accountId,
        assignedSubAccountIds: actor.scope.subAccountIds.filter((id) =>
          profile.activeSubAccounts.some((shop) => shop.id === id),
        ),
      },
    };
  }

  /** Décision n° 110 : un compte désactivé lit encore mais n'écrit plus */
  assertActive(shipper: MerchantShipper): void {
    if (shipper.profile.status !== 'ACTIVE') throw ParcelErrors.accountDisabled();
  }
}
