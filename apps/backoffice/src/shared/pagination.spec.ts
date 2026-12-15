import { describe, expect, it } from 'vitest';
import { pageWindow, parsePage, parsePageSize, type PageWindowItem } from './pagination';

/** `1 … 4 [5] 6 … 21` écrit en texte pour des attentes lisibles */
const show = (items: PageWindowItem[]) =>
  items.map((item) => (item.type === 'page' ? String(item.page) : '…')).join(' ');

describe('pageWindow (décision n° 96)', () => {
  it('Décision 96 : toutes les pages quand il y en a 7 au plus', () => {
    expect(show(pageWindow(1, 1))).toBe('1');
    expect(show(pageWindow(3, 7))).toBe('1 2 3 4 5 6 7');
  });

  it('Décision 96 : début, milieu et fin d’une longue liste', () => {
    expect(show(pageWindow(1, 20))).toBe('1 2 3 4 5 … 20');
    expect(show(pageWindow(4, 20))).toBe('1 2 3 4 5 … 20');
    expect(show(pageWindow(5, 20))).toBe('1 … 4 5 6 … 20');
    expect(show(pageWindow(17, 20))).toBe('1 … 16 17 18 19 20');
    expect(show(pageWindow(20, 20))).toBe('1 … 16 17 18 19 20');
  });

  it('Décision 96 : une ellipsis cache toujours au moins deux pages, et dit combien', () => {
    for (let count = 8; count <= 30; count++) {
      for (let page = 1; page <= count; page++) {
        const items = pageWindow(page, count);
        expect(items.length).toBeLessThanOrEqual(7);
        for (const item of items)
          if (item.type === 'ellipsis') expect(item.hidden).toBeGreaterThanOrEqual(2);
        const shown = items.flatMap((item) => (item.type === 'page' ? [item.page] : []));
        const hidden = items.reduce(
          (sum, item) => sum + (item.type === 'ellipsis' ? item.hidden : 0),
          0,
        );
        expect(shown.length + hidden).toBe(count);
        expect(shown).toContain(page);
      }
    }
  });

  it('Décision 96 : valeurs de l’adresse nettoyées', () => {
    expect(parsePageSize('50')).toBe(50);
    expect(parsePageSize('7')).toBe(25);
    expect(parsePageSize('10')).toBe(25);
    expect(parsePageSize('')).toBe(25);
    expect(parsePage('3')).toBe(3);
    expect(parsePage('0')).toBe(1);
    expect(parsePage('abc')).toBe(1);
  });
});
