/**
 * Délai de livraison d'une zone, tel que donné par la liste officielle Droppex des dépôts, zones et
 * délais (docs/livraison-ste-corrige-format-original (1).xlsx, décision n° 42). Fonctions pures.
 */
export const DELIVERY_DELAY_KINDS = ['HOURS', 'WEEKLY', 'OUT_OF_ZONE', 'UNDEFINED'] as const;
export type DeliveryDelayKind = (typeof DELIVERY_DELAY_KINDS)[number];

export interface DeliveryDelay {
  /** HOURS : délai en heures ; WEEKLY : passages par semaine ; OUT_OF_ZONE : non desservie ; UNDEFINED : non fourni */
  kind: DeliveryDelayKind;
  minHours: number | null;
  maxHours: number | null;
  /** Passages par semaine (0,5 = une fois toutes les deux semaines) */
  perWeek: number | null;
  /** Libellé exact de la liste officielle */
  label: string | null;
}

const UNDEFINED_DELAY: DeliveryDelay = {
  kind: 'UNDEFINED',
  minHours: null,
  maxHours: null,
  perWeek: null,
  label: null,
};

/**
 * Lit un libellé de délai : « 24h », « 24h /48 h », « 2 fois/semaine », « une fois /2semaine »,
 * « hors zone »… Libellé absent : UNDEFINED. Libellé inconnu : erreur (jamais de délai deviné).
 */
export function parseDelay(raw: string | null | undefined): DeliveryDelay {
  const label = raw?.replace(/\s+/g, ' ').trim() || null;
  if (!label) return UNDEFINED_DELAY;
  const compact = label.toLowerCase().replace(/\s+/g, '');

  if (compact === 'horszone') {
    return { kind: 'OUT_OF_ZONE', minHours: null, maxHours: null, perWeek: null, label };
  }
  const hours = /^(\d+)h(?:\/(\d+)h)?$/.exec(compact);
  if (hours) {
    const min = Number(hours[1]);
    const max = hours[2] ? Number(hours[2]) : min;
    if (max < min) throw new Error(`Délai incohérent : « ${label} »`);
    return { kind: 'HOURS', minHours: min, maxHours: max, perWeek: null, label };
  }
  // « 2 fois/semaine », « une fois/semaine », « une fois/2semaine »
  const weekly = /^(\d+|une?)fois\/(\d*)semaines?$/.exec(compact);
  if (weekly) {
    const times = /^\d+$/.test(weekly[1]!) ? Number(weekly[1]) : 1;
    const weeks = weekly[2] ? Number(weekly[2]) : 1;
    return { kind: 'WEEKLY', minHours: null, maxHours: null, perWeek: times / weeks, label };
  }
  throw new Error(`Délai de livraison non reconnu : « ${label} »`);
}
