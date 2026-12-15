// Saisie d'une date au clavier (JJ/MM/AAAA) ; le formulaire garde la date ISO (AAAA-MM-JJ).

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Vrai si `value` est une date ISO qui existe au calendrier (pas de 31/02) */
export function isIsoDate(value: string): boolean {
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

/** Texte affiché : date ISO en JJ/MM/AAAA ; une saisie incomplète reste telle quelle */
export function isoToDateText(value: string): string {
  const match = ISO_DATE.exec(value);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value;
}

/** Chiffres tapés mis en forme au fil de la saisie : « 0105 » → « 01/05 » */
export function maskDateText(text: string): string {
  const digits = text.replace(/\D/g, '').slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('/');
}

/**
 * Valeur du formulaire pour un texte saisi : date ISO si le texte est complet et que la date
 * existe, `''` si rien n'est saisi, sinon le texte lui-même (refusé ensuite par le schéma). Une
 * date ISO collée telle quelle est acceptée.
 */
export function dateTextToIso(text: string): string {
  const trimmed = text.trim();
  if (ISO_DATE.test(trimmed)) return trimmed;
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 0) return '';
  if (digits.length === 8) {
    const iso = `${digits.slice(4)}-${digits.slice(2, 4)}-${digits.slice(0, 2)}`;
    if (isIsoDate(iso)) return iso;
  }
  return trimmed;
}

/** Date locale (minuit) d'une date ISO, pour le calendrier */
export function isoToLocalDate(value: string): Date | undefined {
  if (!isIsoDate(value)) return undefined;
  const [year, month, day] = value.split('-').map(Number) as [number, number, number];
  return new Date(year, month - 1, day);
}

/** Date ISO d'une date locale choisie dans le calendrier */
export function localDateToIso(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
