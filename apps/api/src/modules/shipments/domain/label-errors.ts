import { DomainError } from '../../../core/errors/domain-error.js';

/**
 * Erreurs des bordereaux (DAT §8 `POST /labels` ; décisions n° 117 à 120), traduites dans
 * `@droppex/i18n` errors.json.
 */
export const LabelErrors = {
  /** Colis inconnus, supprimés, d'un autre compte ou hors de l'affectation du membre */
  parcelsNotFound: (indexes: readonly number[]) =>
    new DomainError(
      'LABEL_PARCELS_NOT_FOUND',
      422,
      'Colis introuvables',
      indexes.map((i) => ({
        path: `parcelIds.${i}`,
        code: 'LABEL_PARCELS_NOT_FOUND',
        message: 'Colis introuvable',
      })),
    ),
  /** Plafond du lot (paramètre `shipments.labels_max_per_batch`) */
  batchTooLarge: (max: number) =>
    new DomainError('LABEL_BATCH_TOO_LARGE', 422, `Lot trop grand : ${max} colis au plus`),
  batchNotFound: () =>
    new DomainError('LABEL_BATCH_NOT_FOUND', 404, 'Lot de bordereaux introuvable'),
  /** PDF demandé avant d'être prêt, ou lot en échec */
  batchNotReady: () => new DomainError('LABEL_BATCH_NOT_READY', 409, 'Bordereaux pas encore prêts'),
};

/** Codes enregistrés sur un lot en échec (`label_batches.error_code`), jamais renvoyés en 4xx */
export const LABEL_FAILURE_CODES = {
  renderFailed: 'LABEL_RENDER_FAILED',
  parcelsGone: 'LABEL_PARCELS_NOT_FOUND',
} as const;
