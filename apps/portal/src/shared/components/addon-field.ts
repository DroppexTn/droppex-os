/**
 * Champ avec un indicatif ou une unité collé (`PhoneInput` « +216 », `MoneyInput` « DT ») : le
 * cadre, l'anneau de focus et l'état d'erreur sont portés par le conteneur, pour entourer le champ
 * et son étiquette ensemble ; le champ lui-même devient transparent. Mêmes jetons que l'`Input` de
 * `@droppex/ui`.
 */
export const ADDON_FIELD_CLASS = [
  'flex h-10 w-full min-w-0 max-md:h-11 overflow-hidden rounded-xl border border-input bg-card shadow-xs transition-[color,box-shadow] dark:bg-input/30',
  'has-[input:focus-visible]:border-ring has-[input:focus-visible]:ring-[3px] has-[input:focus-visible]:ring-ring/50',
  'has-[input[aria-invalid=true]]:border-destructive has-[input[aria-invalid=true]]:ring-destructive/20 dark:has-[input[aria-invalid=true]]:ring-destructive/40',
  'has-[input:disabled]:opacity-50',
].join(' ');

/** Indicatif ou unité : ajouter `border-e` (avant le champ) ou `border-s` (après) */
export const ADDON_LABEL_CLASS =
  'inline-flex shrink-0 items-center border-input bg-muted px-3 text-sm text-muted-foreground';

/** Champ sans cadre propre, dans le conteneur `ADDON_FIELD_CLASS` */
export const ADDON_INPUT_CLASS =
  'h-full max-md:h-full rounded-none border-0 bg-transparent shadow-none focus-visible:ring-0 aria-invalid:ring-0 dark:bg-transparent disabled:opacity-100';
