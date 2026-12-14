import { describe, expect, it } from 'vitest';
import { dateTextToIso, isIsoDate, isoToDateText, maskDateText } from './date-text';

describe('Saisie d’une date en JJ/MM/AAAA', () => {
  it('pose les barres au fil de la frappe', () => {
    expect(maskDateText('01')).toBe('01');
    expect(maskDateText('0105')).toBe('01/05');
    expect(maskDateText('01051990')).toBe('01/05/1990');
    expect(maskDateText('01/05/199012')).toBe('01/05/1990');
  });

  it('donne la date ISO d’une saisie complète et valide, sinon le texte', () => {
    expect(dateTextToIso('01/05/1990')).toBe('1990-05-01');
    expect(dateTextToIso('1990-05-01')).toBe('1990-05-01');
    expect(dateTextToIso('')).toBe('');
    expect(dateTextToIso('01/05')).toBe('01/05');
    expect(dateTextToIso('31/02/1990')).toBe('31/02/1990');
  });

  it('refuse une date qui n’existe pas au calendrier', () => {
    expect(isIsoDate('1990-02-28')).toBe(true);
    expect(isIsoDate('1990-02-29')).toBe(false);
    expect(isIsoDate('1992-02-29')).toBe(true);
    expect(isIsoDate('01/05/1990')).toBe(false);
  });

  it('affiche une date ISO en JJ/MM/AAAA', () => {
    expect(isoToDateText('1990-05-01')).toBe('01/05/1990');
    expect(isoToDateText('01/05')).toBe('01/05');
  });
});
