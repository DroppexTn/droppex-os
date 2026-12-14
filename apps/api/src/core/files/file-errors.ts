import { DomainError } from '../errors/domain-error.js';

/** Erreurs des fichiers (DAT §11, décisions n° 88 et 89), traduites dans `@droppex/i18n` errors.json. */
export const FileErrors = {
  tooLarge: (maxBytes: number) =>
    new DomainError('FILE_TOO_LARGE', 413, `Fichier trop lourd (${maxBytes} octets au plus)`),
  typeNotAllowed: () =>
    new DomainError('FILE_TYPE_NOT_ALLOWED', 415, 'Type de fichier non accepté'),
  missing: () =>
    new DomainError('VALIDATION_FAILED', 400, 'Requête invalide', [
      { path: 'file', code: 'FILE_REQUIRED', message: 'Fichier attendu dans le champ « file »' },
    ]),
  /** Fichier inconnu, supprimé, d'un autre auteur, d'un autre usage ou déjà rattaché */
  notFound: (paths: string[]) =>
    new DomainError(
      'FILE_NOT_FOUND',
      422,
      'Fichier introuvable ou déjà utilisé',
      paths.map((path) => ({
        path,
        code: 'FILE_NOT_FOUND',
        message: 'Fichier introuvable ou déjà utilisé',
      })),
    ),
} as const;
