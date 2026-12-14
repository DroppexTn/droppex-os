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
};
