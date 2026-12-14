// Règles du compte client (DS-07 §6.1, DS-01 §4, DS-03 §1.1). Fonctions pures : ni NestJS, ni Prisma,
// ni horloge système (la date du jour est passée par l'appelant).

export const ACCOUNT_OFFERS = ['LITE', 'PRO'] as const;
export type AccountOffer = (typeof ACCOUNT_OFFERS)[number];

export const ACCOUNT_STATUSES = ['ACTIVE', 'DISABLED'] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

/** Personne physique ou morale (DS-07 §6.1) */
export const FISCAL_TYPES = ['INDIVIDUAL', 'COMPANY'] as const;
export type FiscalType = (typeof FISCAL_TYPES)[number];

/** Type client (DS-07 §6.1) ; le type A/B/C attend la question n° 75 */
export const CLIENT_TYPES = ['E_COMMERCE', 'B2B', 'C2C'] as const;

/** Modes de facturation (DS-07 §3.1) */
export const BILLING_MODES = ['DIRECT', 'MONTHLY', 'PREPAID'] as const;

/** Tailles de colis (décision n° 19), codes métier non traduits */
export const PARCEL_SIZES = ['P', 'M', 'G', 'TG'] as const;

/** Reversement du COD au marchand (décision n° 82) */
export const PAYOUT_METHODS = ['CASH', 'BANK_TRANSFER'] as const;

/** CIN : 8 chiffres (DS-01 §4) */
export const CIN_PATTERN = /^\d{8}$/;

/** Âge minimum de l'expéditeur personne physique (décision n° 74) */
export const MINIMUM_AGE_YEARS = 18;

/** Une seule adresse de ramassage en Lite (DS-03 §1.1 « 1 adresse fixe, définie au contrat ») */
export const LITE_PICKUP_ADDRESS_LIMIT = 1;

/** Date `AAAA-MM-JJ` */
export type IsoDate = string;

/**
 * Âge révolu à une date : `birthDate` et `today` en `AAAA-MM-JJ` (date civile à Tunis). Né un 29 février :
 * l'anniversaire tombe le 1er mars des années non bissextiles.
 */
export function ageOn(birthDate: IsoDate, today: IsoDate): number {
  const [by, bm, bd] = birthDate.split('-').map(Number) as [number, number, number];
  const [ty, tm, td] = today.split('-').map(Number) as [number, number, number];
  const birthdayPassed = tm > bm || (tm === bm && td >= bd);
  return ty - by - (birthdayPassed ? 0 : 1);
}

export type LegalIdentityProblem =
  | 'ACCOUNT_CIN_REQUIRED'
  | 'ACCOUNT_BIRTH_DATE_REQUIRED'
  | 'ACCOUNT_UNDERAGE'
  | 'ACCOUNT_RNE_REQUIRED';

/**
 * Pièces légales selon le type fiscal (décisions n° 73 et 74) : personne physique = CIN, date de
 * naissance et 18 ans révolus ; personne morale = RNE. Renvoie les problèmes avec le champ concerné.
 */
export function legalIdentityProblems(
  identity: {
    fiscalType: FiscalType;
    cin: string | null;
    birthDate: IsoDate | null;
    rne: string | null;
  },
  today: IsoDate,
): { path: 'cin' | 'birthDate' | 'rne'; code: LegalIdentityProblem }[] {
  const problems: { path: 'cin' | 'birthDate' | 'rne'; code: LegalIdentityProblem }[] = [];
  if (identity.fiscalType === 'INDIVIDUAL') {
    if (!identity.cin) problems.push({ path: 'cin', code: 'ACCOUNT_CIN_REQUIRED' });
    if (!identity.birthDate)
      problems.push({ path: 'birthDate', code: 'ACCOUNT_BIRTH_DATE_REQUIRED' });
    else if (ageOn(identity.birthDate, today) < MINIMUM_AGE_YEARS)
      problems.push({ path: 'birthDate', code: 'ACCOUNT_UNDERAGE' });
  } else if (!identity.rne) {
    problems.push({ path: 'rne', code: 'ACCOUNT_RNE_REQUIRED' });
  }
  return problems;
}

/** Nombre maximal d'adresses de ramassage selon l'offre ; null = pas de limite (Pro, DS-04 §10) */
export function pickupAddressLimit(offer: AccountOffer): number | null {
  return offer === 'LITE' ? LITE_PICKUP_ADDRESS_LIMIT : null;
}

/** Catégories des images de pièces légales (décision n° 88) */
export const DOCUMENT_KINDS = ['CIN', 'PATENTE_RNE'] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

/** Image exigée selon le type fiscal (décision n° 88, suit la n° 73) */
export const REQUIRED_DOCUMENT: Record<FiscalType, DocumentKind> = {
  INDIVIDUAL: 'CIN',
  COMPANY: 'PATENTE_RNE',
};

export type DocumentProblem = 'ACCOUNT_DOCUMENT_REQUIRED' | 'ACCOUNT_DOCUMENT_LIMIT';

/**
 * Images des pièces légales (décision n° 88) : au moins une de la catégorie exigée par le type
 * fiscal, et pas plus de `maxPerKind` par catégorie. `counts` = images gardées après l'action.
 */
export function documentProblems(
  fiscalType: FiscalType,
  counts: Readonly<Record<DocumentKind, number>>,
  maxPerKind: number,
): { path: 'documents'; code: DocumentProblem; kind: DocumentKind }[] {
  const problems: { path: 'documents'; code: DocumentProblem; kind: DocumentKind }[] = [];
  const required = REQUIRED_DOCUMENT[fiscalType];
  if (counts[required] < 1) {
    problems.push({ path: 'documents', code: 'ACCOUNT_DOCUMENT_REQUIRED', kind: required });
  }
  for (const kind of DOCUMENT_KINDS) {
    if (counts[kind] > maxPerKind) {
      problems.push({ path: 'documents', code: 'ACCOUNT_DOCUMENT_LIMIT', kind });
    }
  }
  return problems;
}

/** Nombre d'images par catégorie */
export function countDocuments(
  documents: readonly { kind: DocumentKind }[],
): Record<DocumentKind, number> {
  const counts: Record<DocumentKind, number> = { CIN: 0, PATENTE_RNE: 0 };
  for (const document of documents) counts[document.kind] += 1;
  return counts;
}
