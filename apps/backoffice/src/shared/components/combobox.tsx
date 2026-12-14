import { Button } from '@droppex/ui/components/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@droppex/ui/components/command';
import { Popover, PopoverContent, PopoverTrigger } from '@droppex/ui/components/popover';
import { cn } from '@droppex/ui/lib/utils';
import { CheckIcon, ChevronsUpDownIcon, XIcon } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { FieldControlProps } from './field';

export interface ComboboxOption {
  value: string;
  label: string;
  /** Texte secondaire (code, type) */
  hint?: ReactNode;
  /** Groupe d'affichage */
  group?: string;
  /** Mots supplémentaires pour la recherche */
  keywords?: string[];
  disabled?: boolean;
}

interface BaseProps {
  options: ComboboxOption[];
  placeholder: string;
  searchPlaceholder: string;
  emptyLabel: string;
  control?: Partial<FieldControlProps> & { 'aria-label'?: string };
  disabled?: boolean;
  className?: string;
}

function groupOptions(options: ComboboxOption[]) {
  const groups = new Map<string, ComboboxOption[]>();
  for (const option of options) {
    const key = option.group ?? '';
    groups.set(key, [...(groups.get(key) ?? []), option]);
  }
  return [...groups.entries()];
}

function OptionList({
  options,
  searchPlaceholder,
  emptyLabel,
  isSelected,
  onSelect,
}: {
  options: ComboboxOption[];
  searchPlaceholder: string;
  emptyLabel: string;
  isSelected: (value: string) => boolean;
  onSelect: (value: string) => void;
}) {
  const grouped = useMemo(() => groupOptions(options), [options]);
  return (
    <Command>
      <CommandInput placeholder={searchPlaceholder} />
      <CommandList>
        <CommandEmpty>{emptyLabel}</CommandEmpty>
        {grouped.map(([group, items]) => (
          <CommandGroup key={group || '-'} heading={group || undefined}>
            {items.map((option) => (
              <CommandItem
                key={option.value}
                value={`${option.label} ${option.value}`}
                keywords={option.keywords}
                disabled={option.disabled}
                onSelect={() => onSelect(option.value)}
              >
                <CheckIcon
                  aria-hidden
                  className={cn('size-4', isSelected(option.value) ? 'opacity-100' : 'opacity-0')}
                />
                <span className="flex-1 truncate">{option.label}</span>
                {option.hint && (
                  <span className="text-xs text-muted-foreground">{option.hint}</span>
                )}
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
    </Command>
  );
}

/** Liste avec recherche à la saisie (guide UI/UX §6.2, §6.3), une seule valeur. */
export function Combobox({
  value,
  onChange,
  allowClear,
  ...props
}: BaseProps & {
  value: string | null;
  onChange: (value: string | null) => void;
  allowClear?: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const selected = props.options.find((option) => option.value === value);
  return (
    <div className={cn('flex gap-2', props.className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            disabled={props.disabled}
            className="min-w-0 flex-1 justify-between font-normal aria-invalid:border-destructive"
            {...props.control}
          >
            <span className={cn('truncate', !selected && 'text-muted-foreground')}>
              {selected?.label ?? props.placeholder}
            </span>
            <ChevronsUpDownIcon className="opacity-50" aria-hidden />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-(--radix-popover-trigger-width) min-w-64 p-0" align="start">
          <OptionList
            options={props.options}
            searchPlaceholder={props.searchPlaceholder}
            emptyLabel={props.emptyLabel}
            isSelected={(candidate) => candidate === value}
            onSelect={(candidate) => {
              onChange(candidate === value && allowClear ? null : candidate);
              setOpen(false);
            }}
          />
        </PopoverContent>
      </Popover>
      {allowClear && value && !props.disabled && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="max-md:size-11"
          aria-label={t('ui:actions.clear')}
          onClick={() => onChange(null)}
        >
          <XIcon aria-hidden />
        </Button>
      )}
    </div>
  );
}

/** Liste avec recherche, plusieurs valeurs : les choix s'affichent en pastilles retirables. */
export function MultiCombobox({
  values,
  onChange,
  ...props
}: BaseProps & { values: string[]; onChange: (values: string[]) => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const byValue = new Map(props.options.map((option) => [option.value, option]));
  const toggle = (value: string) =>
    onChange(values.includes(value) ? values.filter((v) => v !== value) : [...values, value]);
  return (
    <div className={cn('space-y-2', props.className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            disabled={props.disabled}
            className="w-full justify-between font-normal aria-invalid:border-destructive"
            {...props.control}
          >
            <span className="truncate text-muted-foreground">
              {values.length > 0
                ? t('ui:form.selectedCount', { count: values.length })
                : props.placeholder}
            </span>
            <ChevronsUpDownIcon className="opacity-50" aria-hidden />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-(--radix-popover-trigger-width) min-w-64 p-0" align="start">
          <OptionList
            options={props.options}
            searchPlaceholder={props.searchPlaceholder}
            emptyLabel={props.emptyLabel}
            isSelected={(value) => values.includes(value)}
            onSelect={toggle}
          />
        </PopoverContent>
      </Popover>
      {values.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {values.map((value) => (
            <li key={value}>
              <span className="inline-flex h-7 items-center gap-1 rounded-full border bg-muted ps-2.5 pe-1 text-xs font-medium">
                {byValue.get(value)?.label ?? value}
                {!props.disabled && (
                  <button
                    type="button"
                    className="inline-flex size-5 items-center justify-center rounded-full hover:bg-muted-foreground/20 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    aria-label={t('ui:actions.removeItem', {
                      item: byValue.get(value)?.label ?? value,
                    })}
                    onClick={() => toggle(value)}
                  >
                    <XIcon className="size-3" aria-hidden />
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
