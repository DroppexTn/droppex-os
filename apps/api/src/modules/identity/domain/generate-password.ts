import { randomInt } from 'node:crypto';

/**
 * Mot de passe provisoire généré par le serveur (décision n° 61 : accès envoyés par e-mail ou copiés).
 * Même alphabet que le générateur du back-office : sans caractères ambigus (0/O, 1/l/I) pour qu'il se
 * dicte et se recopie sans erreur ; au moins une minuscule, une majuscule, un chiffre et un symbole.
 */
const CLASSES = [
  'abcdefghijkmnopqrstuvwxyz',
  'ABCDEFGHJKLMNPQRSTUVWXYZ',
  '23456789',
  '!@#$%&*?-_+=',
] as const;
const ALL = CLASSES.join('');

export const GENERATED_PASSWORD_LENGTH = 16;

const pick = (chars: string) => chars[randomInt(chars.length)]!;

export function generatePassword(length = GENERATED_PASSWORD_LENGTH): string {
  const chars = CLASSES.map(pick);
  while (chars.length < length) chars.push(pick(ALL));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j]!, chars[i]!];
  }
  return chars.join('');
}
