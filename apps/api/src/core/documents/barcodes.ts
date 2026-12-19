import bwipjs from 'bwip-js';
import { trusted, type SafeHtml } from './html.js';

/**
 * Codes-barres des documents (DAT §4 : bwip-js), en SVG inséré dans le HTML : net à toute taille
 * d'impression, sans fichier à part. Le texte lisible est imprimé par le gabarit, pas par le code.
 */

/** Code 128 (références S…, S…-n/N, E…, L…, R…) */
export function code128Svg(text: string, options: { height?: number } = {}): SafeHtml {
  const svg = bwipjs.toSVG({
    bcid: 'code128',
    text,
    height: options.height ?? 12,
    scale: 3,
    includetext: false,
    paddingwidth: 0,
    paddingheight: 0,
  });
  return trusted(stretch(svg));
}

/** QR Code (DS-06 §7.1), correction d'erreur M : lisible même sur une étiquette froissée */
export function qrSvg(text: string): SafeHtml {
  // `eclevel` est une option de BWIPP que les types de bwip-js ne déclarent pas
  const options: bwipjs.RenderOptions & { eclevel: 'L' | 'M' | 'Q' | 'H' } = {
    bcid: 'qrcode',
    text,
    eclevel: 'M',
    scale: 4,
    paddingwidth: 0,
    paddingheight: 0,
  };
  const svg = bwipjs.toSVG(options);
  return trusted(stretch(svg));
}

/**
 * Le SVG de bwip-js a une taille fixe en pixels : on garde son `viewBox` et on laisse le CSS fixer
 * la taille (`width:100%`), pour que la même case s'adapte à l'A4 comme au quart d'A4.
 */
function stretch(svg: string): string {
  return svg.replace(
    /<svg([^>]*?)\swidth="[^"]*"\s+height="[^"]*"/,
    '<svg$1 preserveAspectRatio="none"',
  );
}
