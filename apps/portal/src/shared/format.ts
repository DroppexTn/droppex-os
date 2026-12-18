/**
 * Initiales d'un nom affiché (avatar) : première lettre du premier et du dernier mot, en ignorant
 * ce qui n'est pas un mot et les annotations (« Chef Sousse (dev) » → « CS », « Ali - Ben » → « AB »).
 */
export function initials(name: string): string {
  // Les annotations entre parenthèses ou crochets ne font pas partie du nom : « (dev) », « [test] »
  const wordsOf = (text: string) => text.match(/\p{L}[\p{L}\p{M}'’-]*/gu) ?? [];
  const stripped = wordsOf(name.replace(/\([^)]*\)|\[[^\]]*\]/g, ' '));
  // Nom fait d'une seule annotation : on garde ses mots plutôt qu'un avatar vide
  const words = stripped.length > 0 ? stripped : wordsOf(name);
  const first = words[0]?.[0] ?? '';
  const last = words.length > 1 ? (words.at(-1)?.[0] ?? '') : '';
  return (first + last).toUpperCase();
}

/** Téléphone tunisien lisible : +216 98 450 123 (guide UI/UX §8) */
export function formatPhone(phone: string | null | undefined): string {
  if (!phone) return '';
  const match = /^\+216(\d{2})(\d{3})(\d{3})$/.exec(phone);
  return match ? `+216 ${match[1]} ${match[2]} ${match[3]}` : phone;
}

/** Coordonnées GPS lisibles, ou chaîne vide */
export function formatCoordinates(lat: number | null, lng: number | null): string {
  if (lat === null || lng === null) return '';
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}
