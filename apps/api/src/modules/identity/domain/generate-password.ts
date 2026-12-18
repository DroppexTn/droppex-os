import { randomInt } from 'node:crypto';

/**
 * Mot de passe provisoire généré par le serveur (décision n° 61 : accès envoyés par e-mail ou copiés).
 * Décision n° 100 : simple à saisir, minuscules et chiffres seulement, 8 caractères. Même alphabet que
 * le générateur du back-office, sans caractères ambigus (l, 0, 1) pour qu'il se dicte et se recopie
 * sans erreur ; au moins une lettre et un chiffre.
 */
const CLASSES = ['abcdefghijkmnopqrstuvwxyz', '23456789'] as const;
const ALL = CLASSES.join('');

export const GENERATED_PASSWORD_LENGTH = 8;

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
