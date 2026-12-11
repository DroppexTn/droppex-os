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

/** Délai saisi par l'administrateur (décision n° 64) : le type et ses seules valeurs utiles */
export type DelayInput =
  | { kind: 'HOURS'; minHours: number; maxHours?: number | null }
  | { kind: 'WEEKLY'; perWeek: number }
  | { kind: 'OUT_OF_ZONE' }
  | { kind: 'UNDEFINED' };

/**
 * Délai à enregistrer depuis une saisie déjà validée (bornes vérifiées par le schéma de la route).
 * Le maximum vaut le minimum s'il est absent ; les passages sont arrondis au centième (colonne
 * DECIMAL(4,2)). Sans libellé : la saisie n'est plus celle de la liste officielle.
 */
export function delayFromInput(input: DelayInput): DeliveryDelay {
  switch (input.kind) {
    case 'HOURS': {
      const max = input.maxHours ?? input.minHours;
      if (max < input.minHours) throw new Error('Délai incohérent : maximum inférieur au minimum');
      return { kind: 'HOURS', minHours: input.minHours, maxHours: max, perWeek: null, label: null };
    }
    case 'WEEKLY':
      return {
        kind: 'WEEKLY',
        minHours: null,
        maxHours: null,
        perWeek: Math.round(input.perWeek * 100) / 100,
        label: null,
      };
    case 'OUT_OF_ZONE':
      return { kind: 'OUT_OF_ZONE', minHours: null, maxHours: null, perWeek: null, label: null };
    case 'UNDEFINED':
      return UNDEFINED_DELAY;
  }
}
