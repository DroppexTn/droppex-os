/**
 * Politique de mot de passe (DAT §10 « Mots de passe », OWASP ASVS niveau 2, DAT §11) :
 * longueur minimale (paramètre), refus des mots de passe trop courants ou liés à l'identifiant.
 * Pas de règle de composition ni de changement périodique (AV-36 ouverte).
 * La vérification contre les fuites connues (service externe) attend une décision : non faite ici.
 */

/** Mots de passe parmi les plus répandus (extrait des listes publiques), comparés en minuscules. */
const COMMON_PASSWORDS = new Set([
  '123456',
  '123456789',
  '12345678',
  '1234567890',
  '1234567',
  '12345',
  '111111',
  '000000',
  '123123',
  '654321',
  '666666',
  '121212',
  '112233',
  '123321',
  '987654321',
  '1q2w3e4r',
  '1q2w3e4r5t',
  'qwerty',
  'qwerty123',
  'qwertyuiop',
  'azerty',
  'azerty123',
  'azertyuiop',
  'password',
  'password1',
  'password123',
  'passw0rd',
  'motdepasse',
  'motdepasse123',
  'admin',
  'admin123',
  'administrator',
  'welcome',
  'welcome1',
  'letmein',
  'iloveyou',
  'monkey',
  'dragon',
  'football',
  'baseball',
  'sunshine',
  'princess',
  'shadow',
  'superman',
  'master',
  'abc123',
  'abcd1234',
  'trustno1',
  'changeme',
  'secret',
  'bonjour',
  'soleil',
  'tunisie',
  'tunisia',
  'tunis',
  'sousse',
  'sfax',
  'droppex',
  'droppex123',
  'azerty1234',
  'aaaaaa',
  'aaaaaaaa',
  'aaaaaaaaaaaa',
  'qwerty12345',
  '123456789012',
  'password1234',
  'motdepasse1234',
]);

export type PasswordViolation =
  | 'TOO_SHORT'
  | 'TOO_LONG'
  | 'TOO_COMMON'
  | 'CONTAINS_IDENTIFIER'
  // Changement : identique à l'actuel
  | 'SAME_AS_CURRENT';

/** Au-delà, le calcul argon2 deviendrait une porte de saturation. */
export const PASSWORD_MAX_LENGTH = 128;

export function checkPassword(
  password: string,
  minLength: number,
  identifiers: readonly (string | null | undefined)[] = [],
): PasswordViolation[] {
  const violations: PasswordViolation[] = [];
  const length = [...password].length;
  if (length < minLength) violations.push('TOO_SHORT');
  if (length > PASSWORD_MAX_LENGTH) violations.push('TOO_LONG');
  const lower = password.toLowerCase();
  if (COMMON_PASSWORDS.has(lower) || /^(.)\1+$/.test(lower)) violations.push('TOO_COMMON');
  for (const identifier of identifiers) {
    const local = identifier?.toLowerCase().split('@')[0]?.replace(/^\+/, '');
    if (local && local.length >= 4 && lower.includes(local)) {
      violations.push('CONTAINS_IDENTIFIER');
      break;
    }
  }
  return violations;
}

/** Violations qui ne font qu’avertir quand le compte autorise les mots de passe faibles */
export type PasswordWarning = Exclude<PasswordViolation, 'TOO_LONG' | 'SAME_AS_CURRENT'>;

/**
 * Décision n° 60 : évaluation selon le réglage du compte. Règle normale : toute violation bloque.
 * Mots de passe faibles autorisés : seuls bloquent la longueur sous `weakMinLength` et la longueur
 * maximale ; les autres violations de la règle normale deviennent des avertissements.
 */
export function evaluatePassword(
  password: string,
  {
    weakAllowed,
    minLength,
    weakMinLength,
    identifiers = [],
  }: {
    weakAllowed: boolean;
    minLength: number;
    weakMinLength: number;
    identifiers?: readonly (string | null | undefined)[];
  },
): { violations: PasswordViolation[]; warnings: PasswordWarning[] } {
  const normal = checkPassword(password, minLength, identifiers);
  if (!weakAllowed) return { violations: normal, warnings: [] };
  const violations: PasswordViolation[] = [];
  if ([...password].length < weakMinLength) violations.push('TOO_SHORT');
  if (normal.includes('TOO_LONG')) violations.push('TOO_LONG');
  const warnings =
    violations.length > 0 ? [] : normal.filter((v): v is PasswordWarning => v !== 'TOO_LONG');
  return { violations, warnings };
}
