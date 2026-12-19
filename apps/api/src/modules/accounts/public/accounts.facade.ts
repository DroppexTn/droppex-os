import { Inject, Injectable } from '@nestjs/common';
import { AccountsRepository } from '../infrastructure/accounts.repository.js';
import { SubAccountsRepository } from '../infrastructure/sub-accounts.repository.js';

/**
 * Profil d'expédition d'un compte client, lu par `shipments` à la création d'un colis (DAT §5
 * autorise `shipments → accounts`) : offre, statut, agence, coûts TTC du compte (décisions n° 81,
 * 99 et 112) et boutiques actives (décision n° 104). `null` si le compte est supprimé.
 */
export interface ShippingProfile {
  accountId: string;
  offer: 'LITE' | 'PRO';
  status: 'ACTIVE' | 'DISABLED';
  branchId: string;
  salesRepId: string | null;
  deliveryCostMillimes: bigint;
  mediumSupplementMillimes: bigint;
  largeSupplementMillimes: bigint;
  activeSubAccounts: { id: string; businessName: string }[];
}

/** Façade du module `accounts` (DAT §5, §6) : seul point d'entrée des autres modules. */
@Injectable()
export class AccountsFacade {
  constructor(
    @Inject(AccountsRepository) private readonly accounts: AccountsRepository,
    @Inject(SubAccountsRepository) private readonly subAccounts: SubAccountsRepository,
  ) {}

  async getShippingProfile(accountId: string): Promise<ShippingProfile | null> {
    const row = await this.accounts.find(accountId);
    if (!row) return null;
    const shops = await this.subAccounts.listByAccount(accountId);
    return {
      accountId: row.id,
      offer: row.offer,
      status: row.status,
      branchId: row.branchId,
      salesRepId: row.salesRepId,
      deliveryCostMillimes: row.deliveryCostMillimes,
      mediumSupplementMillimes: row.mediumSupplementMillimes,
      largeSupplementMillimes: row.largeSupplementMillimes,
      activeSubAccounts: shops.map((shop) => ({ id: shop.id, businessName: shop.businessName })),
    };
  }
}
