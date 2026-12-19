import type { LabelFormat, ParcelService } from '@droppex/api-client';

/**
 * Bordereaux des colis (DS-03 §4.2 et §5.1, DS-04 §5 ; décisions n° 117 à 120). Le PDF est
 * préparé par le serveur ; l'écran ne fait qu'estimer le nombre d'étiquettes et de pages avant la
 * demande (le serveur renvoie les vrais nombres).
 */
export const LABEL_FORMATS: readonly LabelFormat[] = ['A4', 'A4_ECO_2', 'A4_ECO_4'];

export const LABELS_PER_PAGE: Record<LabelFormat, number> = { A4: 1, A4_ECO_2: 2, A4_ECO_4: 4 };

/** Colis à imprimer : ce qu'il faut pour compter ses étiquettes */
export interface LabelTarget {
  id: string;
  ref: string;
  cartonsCount: number;
  service: ParcelService;
}

/** Une étiquette par carton, plus le talon E… d'une Livraison + échange (DS-01 §2, DS-10 §5.2) */
export function countLabels(parcels: readonly LabelTarget[]): number {
  return parcels.reduce(
    (sum, p) => sum + p.cartonsCount + (p.service === 'DELIVERY_EXCHANGE' ? 1 : 0),
    0,
  );
}

export function countPages(labels: number, format: LabelFormat): number {
  return Math.ceil(labels / LABELS_PER_PAGE[format]);
}

const FORMAT_KEY = 'droppex.portal.labelFormat';

/** Dernier format choisi sur ce poste (l'imprimante ne change pas d'un jour à l'autre) */
export function readLabelFormat(): LabelFormat {
  try {
    const stored = localStorage.getItem(FORMAT_KEY);
    return LABEL_FORMATS.includes(stored as LabelFormat) ? (stored as LabelFormat) : 'A4';
  } catch {
    return 'A4';
  }
}

export function saveLabelFormat(format: LabelFormat): void {
  try {
    localStorage.setItem(FORMAT_KEY, format);
  } catch {
    // Stockage refusé (navigation privée) : le format revient à A4 la prochaine fois
  }
}

/** Message du serveur quand un lot est prêt ou en échec (`shipments.labels.completed`) */
export const LABELS_COMPLETED_MESSAGE = 'shipments.labels.completed';

export function isLabelsCompleted(message: unknown): message is { id: string; status: string } {
  if (typeof message !== 'object' || message === null) return false;
  const { id, status } = message as Record<string, unknown>;
  return typeof id === 'string' && typeof status === 'string';
}
