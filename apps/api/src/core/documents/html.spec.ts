import { describe, expect, it } from 'vitest';
import { code128Svg, qrSvg } from './barcodes.js';
import { html, trusted } from './html.js';

describe('gabarits des documents PDF (DAT §4, §11)', () => {
  it('échappe toute valeur insérée : une saisie ne devient jamais du HTML', () => {
    const name = '<script>alert("x")</script> & Cie';
    expect(html`<p>${name}</p>`.value).toBe(
      '<p>&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; Cie</p>',
    );
  });

  it('garde un fragment déjà sûr et ignore null, undefined et false', () => {
    const inner = html`<b>${'a'}</b>`;
    expect(html`<p>${inner}${null}${undefined}${false}${[trusted('<i>'), 'x']}</p>`.value).toBe(
      '<p><b>a</b><i>x</p>',
    );
  });

  it('produit des codes-barres SVG étirables (code 128 et QR)', () => {
    const bar = code128Svg('S4568765437-1/3').value;
    expect(bar.startsWith('<svg')).toBe(true);
    expect(bar).toContain('viewBox');
    expect(bar).not.toMatch(/<svg[^>]*\swidth="/);
    expect(qrSvg('DPX1|S4568765437|0|22123456|DELIVERY').value).toContain('<svg');
  });
});
