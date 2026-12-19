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

/**
 * Ce que le bordereau imprime de l'expéditeur (DS-03 §5.1, DS-04 §10 ; décision n° 117) : nom
 * commercial et téléphone du compte, première adresse de ramassage, boutiques **même supprimées**
 * (un colis déjà créé garde le nom et le logo de sa boutique) avec le fichier de leur logo.
 */
export interface LabelProfile {
  accountId: string;
  offer: 'LITE' | 'PRO';
  businessName: string;
  phone1: string;
  pickupAddress: { address: string; delegationId: string } | null;
  shops: { id: string; businessName: string; logoFileId: string | null }[];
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

  async getLabelProfile(
    accountId: string,
    shopIds: readonly string[],
  ): Promise<LabelProfile | null> {
    const row = await this.accounts.find(accountId);
    if (!row) return null;
    const shops = await this.subAccounts.listByIdsWithDeleted(accountId, shopIds);
    const pickup = row.pickupAddresses[0];
    return {
      accountId: row.id,
      offer: row.offer,
      businessName: row.businessName,
      phone1: row.phone1,
      pickupAddress: pickup ? { address: pickup.address, delegationId: pickup.delegationId } : null,
      shops: shops.map((shop) => ({
        id: shop.id,
        businessName: shop.businessName,
        logoFileId: shop.deletedAt ? null : shop.logoFileId,
      })),
    };
  }
}
