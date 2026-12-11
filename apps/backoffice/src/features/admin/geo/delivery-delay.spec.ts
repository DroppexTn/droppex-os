import { describe, expect, it } from 'vitest';
import { i18n } from '@/shared/i18n';
import { formatDeliveryDelay } from './delivery-delay';
import { weeklyRounds } from './geo-forms';

const t = i18n.getFixedT('fr');
const delay = (
  kind: 'HOURS' | 'WEEKLY' | 'OUT_OF_ZONE' | 'UNDEFINED',
  values: { minHours?: number; maxHours?: number; perWeek?: number } = {},
) => ({
  kind,
  minHours: values.minHours ?? null,
  maxHours: values.maxHours ?? null,
  perWeek: values.perWeek ?? null,
});

describe('décision n° 64 : délai écrit depuis ses valeurs', () => {
  it('heures fixes ou en fourchette', () => {
    expect(formatDeliveryDelay(t, delay('HOURS', { minHours: 24, maxHours: 24 }))).toBe('24 h');
    expect(formatDeliveryDelay(t, delay('HOURS', { minHours: 24, maxHours: 48 }))).toBe(
      '24 h à 48 h',
    );
  });

  it('passages par semaine ou toutes les deux semaines', () => {
    expect(formatDeliveryDelay(t, delay('WEEKLY', { perWeek: 1 }))).toBe('1 passage par semaine');
    expect(formatDeliveryDelay(t, delay('WEEKLY', { perWeek: 2 }))).toBe('2 passages par semaine');
    expect(formatDeliveryDelay(t, delay('WEEKLY', { perWeek: 0.5 }))).toBe(
      '1 passage toutes les 2 semaines',
    );
    expect(formatDeliveryDelay(t, delay('WEEKLY', { perWeek: 1.5 }))).toBe(
      '3 passages toutes les 2 semaines',
    );
  });

  it('hors zone et non défini', () => {
    expect(formatDeliveryDelay(t, delay('OUT_OF_ZONE'))).toBe('Hors zone');
    expect(formatDeliveryDelay(t, delay('UNDEFINED'))).toBe('Non défini');
  });

  it('retrouve les passages et la période depuis le nombre par semaine', () => {
    expect(weeklyRounds(2)).toEqual({ passes: 2, weeks: 1 });
    expect(weeklyRounds(0.5)).toEqual({ passes: 1, weeks: 2 });
    expect(weeklyRounds(0.33)).toEqual({ passes: 1, weeks: 3 });
  });
});
