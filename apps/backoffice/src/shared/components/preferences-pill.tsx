import { APP_LANGUAGES, type Language } from '@droppex/i18n';
import { Button } from '@droppex/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@droppex/ui/components/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@droppex/ui/components/tooltip';
import { cn } from '@droppex/ui/lib/utils';
import { ChevronDownIcon, MoonIcon, SunIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Flag } from '@/shared/components/language-flag';
import { useLanguageChange } from '@/shared/hooks/use-language';
import { useThemeToggle } from '@/shared/hooks/use-theme';
import { APP_NAME } from '@/shared/i18n';

type Side = 'top' | 'right' | 'bottom' | 'left';

/** Bouton de 32 px d'une pilule : discret, fond `card` au survol et quand son menu est ouvert. */
const PILL_BUTTON =
  'h-8 rounded-lg text-muted-foreground max-md:h-11 hover:bg-card hover:text-foreground data-[state=open]:bg-card data-[state=open]:text-foreground';

/**
 * Cadre commun des pilules (bordure, fond doux, 4 px de marge intérieure) ; `vertical` les
 * empile. Sert aussi au bouton « Réduire le menu », pour qu'il ait le même style.
 */
export function Pill({
  vertical = false,
  className,
  children,
}: {
  vertical?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'inline-flex items-center gap-1 rounded-xl border bg-muted/50 p-1',
        vertical && 'flex-col',
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * Pilule de préférences (écrans de connexion, pied du menu latéral) : langue (drapeau + code,
 * liste fr / en ; une fois connecté, enregistrée sur le profil, décision n° 45) et thème (un
 * bouton à icône dynamique, lune en clair et soleil en sombre, guide UI/UX §3.7).
 * `vertical` : en colonne, drapeau seul (menu latéral réduit). `side` place les infobulles et la
 * liste des langues.
 */
export function PreferencesPill({
  vertical = false,
  side = 'bottom',
  align = 'center',
  className,
}: {
  vertical?: boolean;
  side?: Side;
  align?: 'start' | 'center' | 'end';
  className?: string;
}) {
  const { t, i18n } = useTranslation('nav');
  const changeLanguage = useLanguageChange();
  const theme = useThemeToggle();
  const language = i18n.language as Language;
  const languageLabel = t('sidebar.language', { language: t(`common:languages.${language}`) });
  const themeLabel = theme.dark ? t('theme.toLight') : t('theme.toDark');

  return (
    <Pill vertical={vertical} className={className}>
      <DropdownMenu>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                className={cn(PILL_BUTTON, 'gap-1.5', vertical ? 'w-8 px-0' : 'px-2')}
                aria-label={languageLabel}
              >
                <Flag language={language} className="size-4 rounded-[3px]" />
                {!vertical && (
                  <>
                    <span className="text-xs font-semibold tracking-wide uppercase">
                      {language}
                    </span>
                    <ChevronDownIcon className="size-3 opacity-70" aria-hidden />
                  </>
                )}
              </Button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent side={side} sideOffset={8}>
            {languageLabel}
          </TooltipContent>
        </Tooltip>
        <DropdownMenuContent side={side} align={align} sideOffset={8} className="min-w-44">
          <DropdownMenuLabel className="text-xs text-muted-foreground">
            {t('common:language')}
          </DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={language}
            onValueChange={(value) => void changeLanguage(value as Language)}
          >
            {APP_LANGUAGES[APP_NAME].map((option) => (
              <DropdownMenuRadioItem key={option} value={option} lang={option}>
                <Flag language={option} className="size-4" />
                {t(`common:languages.${option}`)}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <span aria-hidden className={cn('shrink-0 bg-border', vertical ? 'h-px w-5' : 'h-5 w-px')} />

      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className={cn(PILL_BUTTON, 'relative size-8 overflow-hidden max-md:size-11')}
            aria-label={themeLabel}
            onClick={theme.toggle}
          >
            {/* Icône du thème vers lequel on va ; les deux se croisent en tournant */}
            <MoonIcon
              aria-hidden
              className={cn(
                'absolute size-4 transition-transform duration-200 motion-reduce:transition-none',
                theme.dark ? 'scale-0 -rotate-90' : 'scale-100 rotate-0',
              )}
            />
            <SunIcon
              aria-hidden
              className={cn(
                'absolute size-4 transition-transform duration-200 motion-reduce:transition-none',
                theme.dark ? 'scale-100 rotate-0' : 'scale-0 rotate-90',
              )}
            />
          </Button>
        </TooltipTrigger>
        <TooltipContent side={side} sideOffset={8}>
          {themeLabel}
        </TooltipContent>
      </Tooltip>
    </Pill>
  );
}
