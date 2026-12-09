import { formatDate, formatDateTime, type Language } from '@droppex/i18n';
import { Tooltip, TooltipContent, TooltipTrigger } from '@droppex/ui/components/tooltip';
import { useTranslation } from 'react-i18next';
import { useNow } from '../hooks/use-now';

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['day', 86_400],
  ['hour', 3_600],
  ['minute', 60],
];
const WEEK_SECONDS = 7 * 86_400;

/**
 * Date relative (« il y a 5 min ») avec l'heure exacte en infobulle ; au-delà de 7 jours, la date
 * complète (guide UI/UX §8). Heure de Tunisie.
 */
export function RelativeTime({ value }: { value: string }) {
  const now = useNow(60_000);
  const { i18n } = useTranslation();
  const language = i18n.language as Language;
  const date = new Date(value);
  const seconds = Math.round((date.getTime() - now) / 1000);
  const exact = formatDateTime(date, language);
  let label = formatDate(date, language);
  if (Math.abs(seconds) < WEEK_SECONDS) {
    const format = new Intl.RelativeTimeFormat(language, { numeric: 'auto', style: 'short' });
    const [unit, size] = UNITS.find(([, s]) => Math.abs(seconds) >= s) ?? ['second', 1];
    label =
      unit === 'second'
        ? format.format(0, 'minute')
        : format.format(Math.round(seconds / size), unit);
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <time dateTime={value} className="cursor-default whitespace-nowrap" tabIndex={0}>
          {label}
        </time>
      </TooltipTrigger>
      <TooltipContent>{exact}</TooltipContent>
    </Tooltip>
  );
}
