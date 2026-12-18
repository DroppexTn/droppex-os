/**
 * PIN personnel (décision n° 101, AV-06) : exactement 4 chiffres, au choix de la personne, sans
 * contrôle du contenu (0000 et 1234 compris : choix du maître d’ouvrage). La protection vient de
 * la vérification par le serveur et de la déconnexion après trop d’essais.
 */
export const PIN_LENGTH = 4;
export const PIN_PATTERN = /^\d{4}$/;

/** Délais de verrouillage automatique proposés, en minutes ; `null` = jamais (décision n° 101). */
export const SCREEN_LOCK_IDLE_MINUTES = [5, 15, 30] as const;
export type ScreenLockIdleMinutes = (typeof SCREEN_LOCK_IDLE_MINUTES)[number];

export function isValidPinFormat(pin: string): boolean {
  return PIN_PATTERN.test(pin);
}
