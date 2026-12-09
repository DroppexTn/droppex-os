/** Initiales d'un nom affiché (avatar) */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? (parts.at(-1)?.[0] ?? '') : '';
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
