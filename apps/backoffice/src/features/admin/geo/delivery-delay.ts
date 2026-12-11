import type { DeliveryDelay } from '@droppex/api-client';
import type { TFunction } from 'i18next';
import { weeklyRounds } from './geo-forms';

/**
 * Délai de livraison écrit dans la langue de l'écran depuis ses valeurs (décision n° 64) :
 * « 24 h », « 24 h à 48 h », « 2 passages par semaine », « Hors zone »…
 */
export function formatDeliveryDelay(
  t: TFunction,
  delivery: Pick<DeliveryDelay, 'kind' | 'minHours' | 'maxHours' | 'perWeek'>,
  language?: string,
): string {
  const { kind, minHours, maxHours, perWeek } = delivery;
  if (kind === 'HOURS' && minHours !== null) {
    return maxHours !== null && maxHours !== minHours
      ? t('geo:delivery.format.hoursRange', { min: minHours, max: maxHours })
      : t('geo:delivery.format.hours', { count: minHours });
  }
  if (kind === 'WEEKLY' && perWeek !== null) {
    const rounds = weeklyRounds(perWeek);
    if (!rounds) {
      return t('geo:delivery.format.perWeekDecimal', {
        value: new Intl.NumberFormat(language).format(perWeek),
      });
    }
    return rounds.weeks === 1
      ? t('geo:delivery.format.perWeek', { count: rounds.passes })
      : t('geo:delivery.format.perWeeks', { count: rounds.passes, weeks: rounds.weeks });
  }
  return t(kind === 'OUT_OF_ZONE' ? 'geo:delivery.OUT_OF_ZONE' : 'geo:delivery.UNDEFINED');
}
