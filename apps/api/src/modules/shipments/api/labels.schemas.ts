import { z } from 'zod';
import { LABEL_FORMATS } from '../domain/label-sheets.js';

// Formats des routes des bordereaux (règle d'or n° 8 ; DS-03 §5.1, DS-04 §5 ; DAT §8 `POST /labels` ;
// décisions n° 117 à 120).

const uuid = z.uuid();

export const LabelFormatSchema = z.enum(LABEL_FORMATS);

/**
 * Demande d'un lot de bordereaux : les colis dans l'ordre d'impression (doublons ignorés). Le
 * plafond réel est le paramètre `shipments.labels_max_per_batch` (`422 LABEL_BATCH_TOO_LARGE`) ;
 * la borne du schéma ne fait que refuser un corps démesuré.
 */
export const LabelBatchBodySchema = z.strictObject({
  parcelIds: z.array(uuid).min(1).max(2_000),
  format: LabelFormatSchema,
});
export type LabelBatchBody = z.infer<typeof LabelBatchBodySchema>;

export const LabelBatchIdParamSchema = uuid;

/** Lot de bordereaux : préparé par le worker, le PDF se lit par `GET /labels/{id}/pdf` */
export const LabelBatchSchema = z.object({
  id: uuid,
  status: z.enum(['PENDING', 'READY', 'FAILED']),
  format: LabelFormatSchema,
  parcelCount: z.number().int(),
  /** Étiquettes : une par carton, plus un talon par échange E… */
  labelCount: z.number().int(),
  pageCount: z.number().int(),
  /** Code de l'échec (`LABEL_RENDER_FAILED`, `LABEL_PARCELS_NOT_FOUND`) quand `FAILED` */
  errorCode: z.string().nullable(),
  createdAt: z.iso.datetime(),
  completedAt: z.iso.datetime().nullable(),
});
export type LabelBatchDto = z.infer<typeof LabelBatchSchema>;
