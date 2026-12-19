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
