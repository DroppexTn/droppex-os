import { cartonRef } from './parcel-ref.js';

/**
 * Découpe d'un lot de bordereaux en étiquettes et en pages (DS-03 §4.2 et §5.1, DS-04 §5, DS-01 §2,
 * DS-10 §5.2 ; décision n° 117). Pur : sans base ni horloge.
 *
 * - **Une étiquette par carton** : S… pour un envoi d'un seul carton, S…-n/N pour chaque carton
 *   d'un envoi multi-cartons, chacune avec son propre code-barres (DS-04 §2.1 et §5.2).
 * - **Plus un talon E…** pour une Livraison + échange : l'étiquette de l'article à récupérer,
 *   avec sa description (DS-10 §5.2).
 * - Pages : A4 standard (1 étiquette), A4 économique 2 ou 4 par page (OP-09, décision n° 117).
 */
export const LABEL_FORMATS = ['A4', 'A4_ECO_2', 'A4_ECO_4'] as const;
export type LabelFormat = (typeof LABEL_FORMATS)[number];

export const LABELS_PER_PAGE: Record<LabelFormat, number> = {
  A4: 1,
  A4_ECO_2: 2,
  A4_ECO_4: 4,
};

export interface LabelSource {
  ref: string;
  cartonsCount: number;
  /** Échange E… actif (service Livraison + échange), `null` sinon */
  exchange: { ref: string; description: string } | null;
}

export type LabelSlot =
  | {
      kind: 'PARCEL';
      /** Rang du colis dans la demande */
      parcelIndex: number;
      /** Référence imprimée et codée : S… ou S…-n/N */
      ref: string;
      carton: { index: number; total: number };
    }
  | {
      kind: 'EXCHANGE';
      parcelIndex: number;
      /** Référence E… */
      ref: string;
      /** Colis aller lié (S…) */
      parcelRef: string;
      description: string;
    };

/** Étiquettes du lot, dans l'ordre de la demande : cartons du colis, puis son talon d'échange */
export function labelSlots(parcels: readonly LabelSource[]): LabelSlot[] {
  return parcels.flatMap((parcel, parcelIndex): LabelSlot[] => {
    const cartons = Array.from({ length: parcel.cartonsCount }, (_, i): LabelSlot => ({
      kind: 'PARCEL',
      parcelIndex,
      ref: cartonRef(parcel.ref, i + 1, parcel.cartonsCount),
      carton: { index: i + 1, total: parcel.cartonsCount },
    }));
    return parcel.exchange
      ? [
          ...cartons,
          {
            kind: 'EXCHANGE',
            parcelIndex,
            ref: parcel.exchange.ref,
            parcelRef: parcel.ref,
            description: parcel.exchange.description,
          },
        ]
      : cartons;
  });
}

/** Nombre d'étiquettes, sans construire les cases (aperçu de l'écran, contrôle du plafond) */
export function labelCount(
  parcels: readonly { cartonsCount: number; hasExchange: boolean }[],
): number {
  return parcels.reduce((sum, p) => sum + p.cartonsCount + (p.hasExchange ? 1 : 0), 0);
}

export function pageCount(labels: number, format: LabelFormat): number {
  return Math.ceil(labels / LABELS_PER_PAGE[format]);
}

/** Étiquettes rangées par page ; la dernière page peut être incomplète */
export function paginate<T>(slots: readonly T[], format: LabelFormat): T[][] {
  const size = LABELS_PER_PAGE[format];
  const pages: T[][] = [];
  for (let i = 0; i < slots.length; i += size) pages.push(slots.slice(i, i + size));
  return pages;
}
