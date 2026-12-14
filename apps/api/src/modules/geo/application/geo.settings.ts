import { z } from 'zod';
import { defineSetting } from '../../../core/settings/settings.service.js';

/** Paramètres du module `geo` (règle d'or n° 7). */
export const GeoSettings = {
  /** DAT §9 : référentiel géographique en cache Redis « avec une durée de vie » (valeur non fixée). */
  cacheSeconds: defineSetting({
    key: 'geo.cache_seconds',
    schema: z.number().int().min(10).max(86_400),
    defaultValue: 3_600,
    source: 'DAT §9 (durée non fixée : valeur technique provisoire)',
  }),
};
