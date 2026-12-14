/**
 * Identifiant de connexion : e-mail ou téléphone (DAT §10). Le matricule attend la question n° 31.
 * Normalisation seulement (minuscules, format international), aucune règle métier.
 */
export type LoginIdentifier = { kind: 'email'; value: string } | { kind: 'phone'; value: string };

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Numéro tunisien à 8 chiffres, avec ou sans indicatif, en format international +216XXXXXXXX. */
export function normalizePhone(phone: string): string | null {
  const digits = phone.replace(/[\s.()-]/g, '');
  const match = /^(?:\+216|00216|216)?(\d{8})$/.exec(digits);
  return match ? `+216${match[1]}` : null;
}

export function parseIdentifier(raw: string): LoginIdentifier | null {
  const trimmed = raw.trim();
  if (trimmed.includes('@')) return { kind: 'email', value: normalizeEmail(trimmed) };
  const phone = normalizePhone(trimmed);
  return phone ? { kind: 'phone', value: phone } : null;
}
