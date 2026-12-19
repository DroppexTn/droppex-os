import { randomInt } from 'node:crypto';

/**
 * Références des expéditions (DS-01 §2, DS-04 §2.1) : S + 10 chiffres pour le colis, E + les mêmes
 * 10 chiffres pour l'échange lié (décision n° 113), S…-n/N pour les sous-étiquettes multi-cartons.
 */
export const PARCEL_REF_PATTERN = /^S\d{10}$/;

const REF_SPAN = 10_000_000_000; // 10 chiffres

/**
 * Tirage cryptographique (jamais une suite : une référence devinable exposerait les colis des
 * autres marchands). L'unicité est garantie par l'index ; l'appelant retente sur un doublon.
 */
export function generateParcelRef(random: () => number = () => randomInt(0, REF_SPAN)): string {
  return `S${String(random()).padStart(10, '0')}`;
}

/** DS-04 §2.1 : référence du colis retour d'échange, générée avec le colis aller (décision n° 113) */
export function exchangeRefFor(parcelRef: string): string {
  return `E${parcelRef.slice(1)}`;
}

/** DS-04 §2.1, DS-01 §2 : sous-étiquette d'un carton (1/3, 2/3, 3/3) ; un envoi d'un seul carton
 * garde la référence S… telle quelle (les sous-étiquettes n'existent qu'à plusieurs cartons) */
export function cartonRef(parcelRef: string, index: number, total: number): string {
  return total === 1 ? parcelRef : `${parcelRef}-${index}/${total}`;
}
