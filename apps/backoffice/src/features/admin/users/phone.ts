/**
 * Chiffres locaux d'un numéro tunisien saisi ou collé : séparateurs retirés, indicatif `+216`,
 * `00216` ou `216` retiré quand il précède 8 chiffres. Le reste (lettres, longueur) est laissé à
 * la validation du formulaire.
 */
export function localPhoneDigits(raw: string): string {
  const digits = raw.replace(/[\s.\-()/]/g, '').replace(/^\+/, '');
  const withoutPrefix = digits.replace(/^(00216|216)(?=\d{8}$)/, '');
  return withoutPrefix;
}
