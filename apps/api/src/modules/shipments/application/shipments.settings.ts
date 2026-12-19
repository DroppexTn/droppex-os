import { z } from 'zod';
import { defineSetting } from '../../../core/settings/settings.service.js';

/**
 * Paramètres du module `shipments` (règle d'or n° 7) : les valeurs « ex. » des cahiers sont
 * modifiables dans `platform.settings`, jamais écrites en dur.
 */
export const ShipmentsSettings = {
  /** DS-03 §4.2 : assurance Premium « +10 DT TTC » (décision n° 112) */
  insuranceFeeMillimes: defineSetting({
    key: 'shipments.insurance_fee_millimes',
    schema: z.number().int().min(0),
    defaultValue: 10_000,
    source: 'DS-03 §4.2 (assurance Premium, décision n° 112)',
  }),
};

/**
 * Paramètres des bordereaux (décisions n° 117 et 118). Le bloc « Transporteur » et la mention de
 * casse viennent de l'ancien bordereau de la plateforme actuelle, pas des SFD : valeurs **à faire
 * confirmer** par le maître d'ouvrage, réglables sans toucher au code.
 */
export const LabelSettings = {
  /** Plafond d'un lot (DAT §19 point 9 : « un lot de 500 bordereaux ») ; valeur technique */
  maxParcelsPerBatch: defineSetting({
    key: 'shipments.labels_max_per_batch',
    schema: z.number().int().min(1).max(2_000),
    defaultValue: 500,
    source: 'DAT §19 point 9 (lot de 500 bordereaux), décision n° 117',
  }),
  /** Identité légale du transporteur imprimée sur le bordereau (décision n° 118) */
  carrier: defineSetting({
    key: 'shipments.labels_carrier',
    schema: z.object({
      legalName: z.string().min(1).max(120),
      rc: z.string().max(60),
      patente: z.string().max(60),
      address: z.string().max(200),
    }),
    defaultValue: {
      legalName: 'Droppex — Société de livraison de colis',
      rc: 'B09153332017',
      patente: '1524456/Z/A/M/000',
      address: '4001 Rue Hedi Nouira, Sousse, Tunisie',
    },
    source: 'Ancien bordereau de la plateforme actuelle (décision n° 118, à confirmer)',
  }),
  /** Mention de non-responsabilité imprimée en pied de bordereau (décision n° 118), vide = aucune */
  disclaimer: defineSetting({
    key: 'shipments.labels_disclaimer',
    schema: z.string().max(200),
    defaultValue: 'هذه الشركة لا تتحمل مسؤولية التكسير',
    source: 'Ancien bordereau de la plateforme actuelle (décision n° 118, à confirmer)',
  }),
};
