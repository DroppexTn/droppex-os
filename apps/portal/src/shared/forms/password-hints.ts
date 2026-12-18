import type { TFunction } from 'i18next';

/**
 * Indications en direct sur un mot de passe faible (décision n° 60), pour un compte qui les autorise :
 * elles n'empêchent rien et le serveur reste seul juge (sa liste des mots de passe courants n'est pas
 * reprise ici). Mêmes codes que la politique du serveur.
 */
export type PasswordHint = 'TOO_SHORT' | 'TOO_COMMON' | 'CONTAINS_IDENTIFIER';

const SEQUENCES = ['0123456789', 'abcdefghijklmnopqrstuvwxyz', 'azertyuiop', 'qwertyuiop'];

/** Suite de caractères (« 123456 », « abcdef », « azerty ») ou son inverse */
function isSequence(lower: string): boolean {
  if (lower.length < 4) return false;
  return SEQUENCES.some((sequence) => {
    const reversed = [...sequence].reverse().join('');
    return sequence.includes(lower) || reversed.includes(lower);
  });
}

/** Mot de passe trop simple : chiffres seuls, lettres seules, un seul caractère répété, une suite */
function isSimple(password: string): boolean {
  const lower = password.toLowerCase();
  return (
    /^\d+$/.test(password) ||
    /^\p{L}+$/u.test(password) ||
    /^(.)\1+$/u.test(lower) ||
    isSequence(lower)
  );
}

export function passwordHints(
  password: string,
  {
    recommendedLength,
    identifiers = [],
  }: { recommendedLength: number; identifiers?: readonly (string | null | undefined)[] },
): PasswordHint[] {
  if (!password) return [];
  const hints: PasswordHint[] = [];
  if ([...password].length < recommendedLength) hints.push('TOO_SHORT');
  if (isSimple(password)) hints.push('TOO_COMMON');
  const lower = password.toLowerCase();
  const contains = identifiers.some((identifier) => {
    const local = identifier?.toLowerCase().split('@')[0]?.replace(/^\+/, '');
    return Boolean(local && local.length >= 4 && lower.includes(local));
  });
  if (contains) hints.push('CONTAINS_IDENTIFIER');
  return hints;
}

/** Raisons lisibles, séparées par des virgules (« moins de 12 caractères, trop simple ») */
export function passwordReasons(
  t: TFunction,
  hints: readonly string[],
  recommendedLength: number,
): string {
  return hints
    .map((hint) => t(`ui:weakPassword.reasons.${hint}`, { count: recommendedLength }))
    .join(', ');
}
