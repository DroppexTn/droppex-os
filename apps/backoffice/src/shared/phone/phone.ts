/** Longueur d'un numéro tunisien sans son indicatif +216 */
export const PHONE_LOCAL_LENGTH = 8;

/**
 * Chiffres locaux d'un numéro tunisien saisi ou collé : séparateurs retirés, indicatif `+216`,
 * `00216` ou `216` retiré quand il précède 8 chiffres, puis tout ce qui n'est pas un chiffre
 * retiré et 8 chiffres gardés au plus.
 */
export function localPhoneDigits(raw: string): string {
  const digits = raw.replace(/[\s.\-()/]/g, '').replace(/^\+/, '');
  const withoutPrefix = digits.replace(/^(00216|216)(?=\d{8}$)/, '');
  return withoutPrefix.replace(/\D/g, '').slice(0, PHONE_LOCAL_LENGTH);
}

/**
 * Identifiant de connexion écrit dans un message d’accès : l’e-mail, sinon le téléphone en ses 8
 * chiffres locaux, sans indicatif ni espace (« 53877262 »), plus simple à saisir ; la connexion
 * l’accepte tel quel (`normalizePhone` du serveur).
 */
export function loginIdentifier(
  email: string | null | undefined,
  phone: string | null | undefined,
): string {
  return email || localPhoneDigits(phone ?? '');
}
