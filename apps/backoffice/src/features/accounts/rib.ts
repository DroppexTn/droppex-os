// RIB tunisien (décision n° 91) : 20 chiffres, banque (2), agence (3), compte (13) et clé (2).
// Même contrôle que le serveur (`account-rules.ts`), qui reste seul juge.

/** Chiffres seuls : espaces et tirets de la saisie retirés */
export function normalizeRib(value: string): string {
  return value.replace(/[\s\u00a0\u202f-]/g, '');
}

/** 20 chiffres dont la clé est juste : le nombre de 20 chiffres est divisible par 97 */
export function isValidRib(rib: string): boolean {
  return /^\d{20}$/.test(rib) && BigInt(rib) % 97n === 0n;
}

/** Affichage groupé « 08 008 0000123456789 53 » (banque, agence, compte, clé) */
export function formatRib(rib: string): string {
  const digits = normalizeRib(rib);
  if (!/^\d{20}$/.test(digits)) return rib;
  return [digits.slice(0, 2), digits.slice(2, 5), digits.slice(5, 18), digits.slice(18)].join(' ');
}
