/**
 * Frais d'une expédition (DS-03 §4.2, DS-04 §4.1.4) : coût de livraison de base du compte (colis
 * Petit) + supplément Moyen ou Grand (décision n° 99), montants TTC (décision n° 112, OP-15).
 * La taille TG n'a pas de tarif (question n° 25) et n'est pas proposée au marchand (décision n° 112).
 * L'assurance Premium (+10 DT TTC, paramètre `shipments.insurance_fee_millimes`) est enregistrée à
 * part : elle n'est facturée que si le colis est livré (DS-03 §4.2, étape 3).
 */
export type ParcelSize = 'P' | 'M' | 'G' | 'TG';

export interface AccountCosts {
  deliveryCostMillimes: bigint;
  mediumSupplementMillimes: bigint;
  largeSupplementMillimes: bigint;
}

export interface ParcelFeesInput {
  size: ParcelSize;
  insurance: boolean;
  costs: AccountCosts;
  insuranceFeeMillimes: bigint;
}

export interface ParcelFees {
  deliveryFeeMillimes: bigint;
  insuranceFeeMillimes: bigint | null;
}

export function parcelFees({
  size,
  insurance,
  costs,
  insuranceFeeMillimes,
}: ParcelFeesInput): ParcelFees {
  const supplement =
    size === 'M'
      ? costs.mediumSupplementMillimes
      : size === 'G'
        ? costs.largeSupplementMillimes
        : 0n;
  return {
    deliveryFeeMillimes: costs.deliveryCostMillimes + supplement,
    insuranceFeeMillimes: insurance ? insuranceFeeMillimes : null,
  };
}
