import { DomainError } from '../../../../core/errors/domain-error.js';

/** Erreurs du verrouillage de l'écran (décision n° 101). */
export const ScreenLockErrors = {
  notEnabled: () =>
    new DomainError('SCREEN_LOCK_NOT_ENABLED', 422, 'Verrouillage de l’écran non activé'),
  pinInvalid: (remainingAttempts: number) =>
    new DomainError(
      'SCREEN_LOCK_PIN_INVALID',
      422,
      'Code PIN incorrect',
      [{ path: 'pin', code: 'SCREEN_LOCK_PIN_INVALID', message: 'Code PIN incorrect' }],
      undefined,
      { remainingAttempts },
    ),
  attemptsExceeded: () =>
    new DomainError(
      'SCREEN_LOCK_ATTEMPTS_EXCEEDED',
      403,
      'Trop de codes PIN incorrects : session fermée, se reconnecter',
    ),
} as const;
