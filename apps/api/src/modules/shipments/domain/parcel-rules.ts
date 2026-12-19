import type { ParcelSize } from './parcel-fees.js';

/**
 * Règles pures de la création et de la modification d'un colis (DS-03 §4.2, DS-04 §4.1 ;
 * décisions n° 110, 112, 113 et 114). Chaque problème nomme son champ (`errors[]`).
 */

/** DS-03 §4.2 : mobile tunisien de 8 chiffres commençant par 2, 4, 5, 7 ou 9 */
export const TN_PHONE = /^[24579]\d{7}$/;

/** DS-03 §4.2 : de 1 à 10 cartons */
export const CARTONS_MIN = 1;
export const CARTONS_MAX = 10;

/** Décision n° 112 : TG réservé à la rectification au quai, jamais proposé au marchand */
export const MERCHANT_SIZES = ['P', 'M', 'G'] as const satisfies readonly ParcelSize[];

export type ParcelService = 'DELIVERY' | 'DELIVERY_EXCHANGE' | 'PICKUP_RETURN';
/** Décision n° 110 : « Récupération / Return » attend AV-18 (cycle de vie absent de DS-04 §2.2) */
export const AVAILABLE_SERVICES = ['DELIVERY', 'DELIVERY_EXCHANGE'] as const;

export type TimeSlot = 'MORNING' | 'AFTERNOON';

export type ParcelProblemCode =
  | 'PARCEL_SIZE_NOT_ALLOWED'
  | 'PARCEL_SERVICE_NOT_AVAILABLE'
  | 'PARCEL_EXCHANGE_DESCRIPTION_REQUIRED'
  | 'PARCEL_PRO_FIELD_NOT_ALLOWED'
  | 'SUB_ACCOUNT_NOT_FOUND';

export interface ParcelProblem {
  path: string;
  code: ParcelProblemCode;
}

export interface ParcelRulesInput {
  size: ParcelSize;
  service: ParcelService;
  exchangeDescription: string | null;
  offer: 'LITE' | 'PRO';
  /** Champs Pro (décision n° 114, DS-04 §4.1), refusés sur un compte Lite */
  subAccountId: string | null;
  orderId: string | null;
  openingAllowed: boolean | null;
  fragile: boolean;
  timeSlot: TimeSlot | null;
  /** Boutiques du périmètre SUB_ACCOUNT du membre ; vide = toutes (DS-04 §3.1 ligne 9) */
  assignedSubAccountIds: readonly string[];
}

export function parcelProblems(input: ParcelRulesInput): ParcelProblem[] {
  const problems: ParcelProblem[] = [];
  if (!(MERCHANT_SIZES as readonly string[]).includes(input.size)) {
    problems.push({ path: 'size', code: 'PARCEL_SIZE_NOT_ALLOWED' });
  }
  if (!(AVAILABLE_SERVICES as readonly string[]).includes(input.service)) {
    problems.push({ path: 'service', code: 'PARCEL_SERVICE_NOT_AVAILABLE' });
  }
  if (input.service === 'DELIVERY_EXCHANGE' && !input.exchangeDescription?.trim()) {
    problems.push({ path: 'exchangeDescription', code: 'PARCEL_EXCHANGE_DESCRIPTION_REQUIRED' });
  }
  if (input.offer === 'LITE') {
    // Décision n° 114 : boutique, Order ID, ouverture, fragile et créneau sont des fonctions Pro
    for (const [path, used] of [
      ['subAccountId', input.subAccountId !== null],
      ['orderId', input.orderId !== null],
      ['openingAllowed', input.openingAllowed !== null],
      ['fragile', input.fragile],
      ['timeSlot', input.timeSlot !== null],
    ] as const) {
      if (used) problems.push({ path, code: 'PARCEL_PRO_FIELD_NOT_ALLOWED' });
    }
  } else if (input.assignedSubAccountIds.length > 0) {
    // DS-04 §3.1 ligne 9 « selon affectation » : un membre affecté crée dans une de ses boutiques
    if (!input.subAccountId || !input.assignedSubAccountIds.includes(input.subAccountId)) {
      problems.push({ path: 'subAccountId', code: 'SUB_ACCOUNT_NOT_FOUND' });
    }
  }
  return problems;
}
