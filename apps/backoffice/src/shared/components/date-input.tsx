import { Button } from '@droppex/ui/components/button';
import { Calendar } from '@droppex/ui/components/calendar';
import { Input } from '@droppex/ui/components/input';
import { Popover, PopoverContent, PopoverTrigger } from '@droppex/ui/components/popover';
import { CalendarIcon } from 'lucide-react';
import { useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { arTN, enUS, fr } from 'react-day-picker/locale';
import {
  dateTextToIso,
  isoToDateText,
  isoToLocalDate,
  localDateToIso,
  maskDateText,
} from '@/shared/date-text';
import type { FieldControlProps } from './field';

const LOCALES = { fr, en: enUS, ar: arTN } as const;

interface DateInputProps extends FieldControlProps {
  /** Date ISO (AAAA-MM-JJ), `''` ou une saisie incomplète */
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  name?: string;
  ref?: Ref<HTMLInputElement>;
  /** Jour proposé à l'ouverture du calendrier quand le champ est vide (mis en avant, non choisi) */
  suggested: string;
  /** Dernier jour permis (ISO), en général aujourd'hui */
  max: string;
  /** Premier mois proposé dans la liste des années */
  min?: string;
}

/**
 * Date saisie au clavier en JJ/MM/AAAA (barres posées au fil de la frappe) ou choisie dans un
 * calendrier avec listes du mois et de l'année. Le calendrier s'ouvre sur la date du champ, sinon
 * sur `suggested`, mis en avant et focalisé : Entrée ou un clic le choisit. Rien n'est rempli tant
 * qu'aucun jour n'est choisi.
 */
export function DateInput({
  value,
  onChange,
  onBlur,
  name,
  ref,
  suggested,
  max,
  min = '1900-01-01',
  ...control
}: DateInputProps) {
  const { t, i18n } = useTranslation('ui');
  const [open, setOpen] = useState(false);
  // Texte affiché, gardé tel quel pendant la frappe ; resynchronisé quand la valeur change ailleurs
  // (calendrier, remise à zéro du formulaire)
  const [text, setText] = useState(() => isoToDateText(value));
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    if (dateTextToIso(text) !== value) setText(isoToDateText(value));
  }

  const selected = isoToLocalDate(value);
  const suggestedDate = isoToLocalDate(suggested);
  const maxDate = isoToLocalDate(max);
  const locale = LOCALES[i18n.language as keyof typeof LOCALES] ?? fr;

  return (
    <div className="relative" dir="ltr">
      <Input
        {...control}
        ref={ref}
        name={name}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder={t('date.placeholder')}
        value={text}
        onChange={(event) => {
          const masked = maskDateText(event.target.value);
          // Une date ISO collée telle quelle est gardée pour être lue
          const next = /^\d{4}-/.test(event.target.value) ? event.target.value : masked;
          setText(next);
          onChange(dateTextToIso(next));
        }}
        onBlur={() => {
          setText(isoToDateText(dateTextToIso(text)));
          onBlur?.();
        }}
        className="pe-12 tabular-nums"
      />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute end-0.5 top-1/2 -translate-y-1/2 text-muted-foreground max-md:size-11"
            aria-label={t('date.openCalendar')}
          >
            <CalendarIcon aria-hidden />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="end">
          <Calendar
            mode="single"
            captionLayout="dropdown"
            locale={locale}
            selected={selected}
            defaultMonth={selected ?? suggestedDate}
            startMonth={isoToLocalDate(min)}
            endMonth={maxDate}
            disabled={maxDate ? { after: maxDate } : undefined}
            modifiers={selected || !suggestedDate ? undefined : { suggested: suggestedDate }}
            modifiersClassNames={{ suggested: '[&>button]:ring-2 [&>button]:ring-primary' }}
            autoFocus
            onSelect={(date) => {
              if (!date) return;
              onChange(localDateToIso(date));
              setOpen(false);
              onBlur?.();
            }}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}
