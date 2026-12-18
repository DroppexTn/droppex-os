import { z } from 'zod';
import { defineSetting } from '../../../core/settings/settings.service.js';

/** Plafond technique de l'envoi (multer, fichier gardé en mémoire) : borne aussi le paramètre */
export const UPLOAD_HARD_LIMIT_BYTES = 25 * 1024 * 1024;

/** Paramètres du module `accounts` (règle d'or n° 7). */
export const AccountsSettings = {
  documentMaxBytes: defineSetting({
    key: 'accounts.document_max_bytes',
    schema: z.number().int().min(100_000).max(UPLOAD_HARD_LIMIT_BYTES),
    defaultValue: 20 * 1024 * 1024,
    source: 'Décision n° 88 : 20 Mo par image ou PDF de pièce légale (précisé le 14/12/2026)',
  }),
  documentsPerKindMax: defineSetting({
    key: 'accounts.documents_per_kind_max',
    schema: z.number().int().min(1).max(20),
    defaultValue: 5,
    source: 'Décision n° 88 : 5 fichiers au plus par catégorie (CIN, patente / RNE)',
  }),
  logoMaxBytes: defineSetting({
    key: 'accounts.logo_max_bytes',
    schema: z.number().int().min(50_000).max(UPLOAD_HARD_LIMIT_BYTES),
    defaultValue: 2 * 1024 * 1024,
    source:
      'Décision n° 104 : logo d’une boutique (DS-04 §10.1), 2 Mo au plus ; valeur technique provisoire (18/12/2026)',
  }),
  defaultBranchCode: defineSetting({
    key: 'accounts.default_branch_code',
    schema: z.string().trim().max(40).nullable(),
    defaultValue: 'SOUSSE',
    source: 'Décision n° 92 : agence Sousse choisie d’office à la création d’un compte client',
  }),
  defaultDeliveryCostMillimes: defineSetting({
    key: 'accounts.default_delivery_cost_millimes',
    schema: z.number().int().min(0),
    defaultValue: 8_000,
    source: 'Décision n° 92 : coût de livraison proposé, 8 DT',
  }),
  defaultReturnCostMillimes: defineSetting({
    key: 'accounts.default_return_cost_millimes',
    schema: z.number().int().min(0),
    defaultValue: 3_000,
    source: 'Décision n° 92 : coût de retour proposé, 3 DT',
  }),
  defaultMediumSupplementMillimes: defineSetting({
    key: 'accounts.default_medium_supplement_millimes',
    schema: z.number().int().min(0),
    defaultValue: 3_000,
    source: 'Décision n° 99, DS-03 §4.2, DS-08 §3.2 : supplément Moyen proposé, +3 DT',
  }),
  defaultLargeSupplementMillimes: defineSetting({
    key: 'accounts.default_large_supplement_millimes',
    schema: z.number().int().min(0),
    defaultValue: 6_000,
    source: 'Décision n° 99, DS-03 §4.2, DS-08 §3.2 : supplément Grand proposé, +6 DT',
  }),
};
