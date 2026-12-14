/**
 * Mot de passe provisoire généré dans le navigateur (`crypto.getRandomValues`), à transmettre à la
 * personne. 16 caractères, bien au-dessus de la longueur minimale du serveur
 * (`identity.password_min_length`), qui reste seul juge. Sans caractères ambigus (0/O, 1/l/I) pour
 * qu'il se dicte et se recopie sans erreur.
 */
const CLASSES = [
  'abcdefghijkmnopqrstuvwxyz',
  'ABCDEFGHJKLMNPQRSTUVWXYZ',
  '23456789',
  '!@#$%&*?-_+=',
] as const;
const ALL = CLASSES.join('');

export const GENERATED_PASSWORD_LENGTH = 16;

/** Entier uniforme dans [0, max[ (tirage rejeté pour éviter le biais du modulo) */
function randomBelow(max: number): number {
  const limit = Math.floor(0x1_0000_0000 / max) * max;
  const buffer = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buffer);
    if (buffer[0]! < limit) return buffer[0]! % max;
  }
}

const pick = (chars: string) => chars[randomBelow(chars.length)]!;

/** Au moins une minuscule, une majuscule, un chiffre et un symbole, dans un ordre aléatoire. */
export function generatePassword(length = GENERATED_PASSWORD_LENGTH): string {
  const chars = CLASSES.map(pick);
  while (chars.length < length) chars.push(pick(ALL));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomBelow(i + 1);
    [chars[i], chars[j]] = [chars[j]!, chars[i]!];
  }
  return chars.join('');
}
