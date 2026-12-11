import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { delayFromInput, parseDelay } from './delivery-delay.js';

describe('décision n° 42 : délais de la liste officielle', () => {
  it.each([
    ['24h', 24, 24],
    ['24 h', 24, 24],
    ['48 h', 48, 48],
    ['72h', 72, 72],
    ['24h/48h', 24, 48],
    ['24h /48 h', 24, 48],
    ['48h/72h', 48, 72],
    ['48 h/72h', 48, 72],
    ['24h /72h', 24, 72],
  ])('« %s » : %i à %i heures', (label, min, max) => {
    expect(parseDelay(label)).toEqual({
      kind: 'HOURS',
      minHours: min,
      maxHours: max,
      perWeek: null,
      label,
    });
  });

  it.each([
    ['2 fois /semaine', 2],
    ['2 fois/semaine', 2],
    ['2fois/semaine', 2],
    ['une fois /semaine', 1],
    ['une fois /2semaine', 0.5],
    // Libellés de la version corrigée de la liste
    ['1 fois/semaine', 1],
    ['1 fois/2 semaines', 0.5],
  ])('« %s » : %d passage(s) par semaine', (label, perWeek) => {
    expect(parseDelay(label)).toMatchObject({ kind: 'WEEKLY', perWeek, label });
  });

  it('hors zone, et délai absent', () => {
    expect(parseDelay('hors zone ')).toMatchObject({ kind: 'OUT_OF_ZONE', label: 'hors zone' });
    expect(parseDelay('Hors zone')).toMatchObject({ kind: 'OUT_OF_ZONE', label: 'Hors zone' });
    expect(parseDelay(null)).toMatchObject({ kind: 'UNDEFINED', label: null });
    expect(parseDelay('  ')).toMatchObject({ kind: 'UNDEFINED' });
  });

  it('refuse un libellé inconnu ou incohérent au lieu de deviner', () => {
    expect(() => parseDelay('rapide')).toThrow(/non reconnu/);
    expect(() => parseDelay('48h/24h')).toThrow(/incohérent/);
  });

  it('lit tous les délais du fichier de zones livré', () => {
    const file = JSON.parse(
      readFileSync(
        new URL('../../../../prisma/seed/geo/delivery-zones.json', import.meta.url),
        'utf8',
      ),
    ) as { governorates: { zones: { delay: string | null }[] }[] };
    for (const zone of file.governorates.flatMap((g) => g.zones)) {
      expect(() => parseDelay(zone.delay)).not.toThrow();
    }
  });
});

describe('décision n° 64 : délai saisi par l’administrateur', () => {
  it('heures : le maximum vaut le minimum s’il est absent, sans libellé', () => {
    expect(delayFromInput({ kind: 'HOURS', minHours: 48 })).toEqual({
      kind: 'HOURS',
      minHours: 48,
      maxHours: 48,
      perWeek: null,
      label: null,
    });
    expect(delayFromInput({ kind: 'HOURS', minHours: 24, maxHours: 72 })).toMatchObject({
      minHours: 24,
      maxHours: 72,
    });
  });

  it('heures : refuse un maximum inférieur au minimum', () => {
    expect(() => delayFromInput({ kind: 'HOURS', minHours: 48, maxHours: 24 })).toThrow(
      /incohérent/,
    );
  });

  it('passages : arrondis au centième, les heures à null', () => {
    expect(delayFromInput({ kind: 'WEEKLY', perWeek: 1 / 3 })).toEqual({
      kind: 'WEEKLY',
      minHours: null,
      maxHours: null,
      perWeek: 0.33,
      label: null,
    });
  });

  it('hors zone et non défini : aucune valeur', () => {
    for (const kind of ['OUT_OF_ZONE', 'UNDEFINED'] as const) {
      expect(delayFromInput({ kind })).toEqual({
        kind,
        minHours: null,
        maxHours: null,
        perWeek: null,
        label: null,
      });
    }
  });
});
