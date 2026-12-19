/**
 * Gabarits HTML des documents PDF (DAT §4 « Documents ») : toute valeur insérée est **échappée**,
 * sauf un fragment déjà sûr (`SafeHtml`, produit par `html` ou par un générateur de code-barres).
 * Les noms, adresses et remarques viennent des marchands : jamais de HTML brut venu d'une saisie.
 */
export class SafeHtml {
  constructor(readonly value: string) {}

  toString(): string {
    return this.value;
  }
}

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ESCAPES[char]!);
}

function render(value: unknown): string {
  if (value === null || value === undefined || value === false) return '';
  if (value instanceof SafeHtml) return value.value;
  if (Array.isArray(value)) return value.map(render).join('');
  return escapeHtml(String(value));
}

/** Gabarit : `html\`<p>${nom}</p>\`` échappe `nom` ; `null`, `undefined` et `false` ne rendent rien */
export function html(strings: TemplateStringsArray, ...values: unknown[]): SafeHtml {
  let out = strings[0]!;
  values.forEach((value, i) => {
    out += render(value) + strings[i + 1]!;
  });
  return new SafeHtml(out);
}

/** Fragment écrit par le code lui-même (CSS, SVG généré) ; jamais une saisie */
export function trusted(value: string): SafeHtml {
  return new SafeHtml(value);
}
