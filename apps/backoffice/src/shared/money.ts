/**
 * Montants saisis en dinars (DT) avec au plus 3 décimales, échangés avec l'API en millimes entiers
 * (règle d'or n° 2 : 1 DT = 1 000 millimes). Aucun nombre à virgule n'intervient dans le calcul.
 */

/**
 * Texte saisi (« 7 », « 7,5 », « 7.500 », « 1 420,000 ») → millimes entiers, ou `null` si la saisie
 * n'est pas un montant positif ou nul à 3 décimales au plus.
 */
export function parseAmountToMillimes(text: string): number | null {
  // Espaces (y compris insécables) et séparateurs de milliers ignorés ; virgule ou point décimal
  const compact = text.replace(/[\s\u00a0\u202f]/g, '');
  const match = /^(\d+)(?:[.,](\d{0,3}))?$/.exec(compact);
  if (!match) return null;
  const whole = match[1]!;
  const decimals = (match[2] ?? '').padEnd(3, '0');
  const millimes = Number(whole) * 1000 + Number(decimals);
  return Number.isSafeInteger(millimes) ? millimes : null;
}

/** Millimes → texte du champ de saisie, 3 décimales et virgule (« 7,500 ») */
export function millimesToInput(millimes: number): string {
  const whole = Math.trunc(millimes / 1000);
  const rest = String(millimes % 1000).padStart(3, '0');
  return `${whole},${rest}`;
}
