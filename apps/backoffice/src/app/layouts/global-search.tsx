import { Button } from '@droppex/ui/components/button';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@droppex/ui/components/command';
import { SearchIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useMe } from '@/shared/auth/use-me';
import { isTypingTarget, modShortcut } from '@/shared/keyboard';
import { allowedNavigation } from './navigation';

/** Raccourci affiché selon le poste : ⌘ sur Mac, Ctrl ailleurs (les deux sont acceptés). */
const MOD_K = modShortcut('k');
const SHORTCUT = { label: MOD_K.label, aria: `${MOD_K.aria} /` };

/**
 * Recherche globale (guide UI/UX §5.1 : raccourci `/` ou `Ctrl+K`) : palette de commandes
 * qui ouvre les écrans permis par les droits ; la recherche de colis et de clients viendra
 * avec leurs modules (DAT §18).
 */
export function GlobalSearch() {
  const { t } = useTranslation('nav');
  const me = useMe();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const groups = allowedNavigation(me.permissions);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const shortcut =
        ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') ||
        (event.key === '/' && !isTypingTarget(event.target));
      if (!shortcut) return;
      event.preventDefault();
      setOpen((value) => !value);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <>
      <Button
        variant="outline"
        className="group hidden h-10 w-full max-w-md flex-1 cursor-text justify-start gap-2.5 rounded-xl border-slate-200 bg-slate-50 ps-3 pe-2 font-normal text-slate-500 shadow-none transition-colors hover:border-slate-300 hover:bg-card hover:text-slate-600 md:inline-flex dark:border-border dark:bg-muted/40 dark:text-muted-foreground dark:hover:border-input dark:hover:bg-muted dark:hover:text-foreground"
        aria-label={t('search.label')}
        aria-keyshortcuts={SHORTCUT.aria}
        onClick={() => setOpen(true)}
      >
        <SearchIcon
          className="size-[18px] shrink-0 text-slate-400 transition-colors group-hover:text-slate-500 dark:text-muted-foreground"
          strokeWidth={1.75}
          aria-hidden
        />
        <span className="truncate">{t('search.placeholder')}</span>
        <kbd
          aria-hidden
          className="ms-auto hidden h-6 shrink-0 items-center rounded-md border border-slate-200 bg-card px-1.5 font-sans text-[11px] font-medium text-slate-500 lg:inline-flex dark:border-border dark:text-muted-foreground"
        >
          {SHORTCUT.label}
        </kbd>
      </Button>
      <Button
        variant="outline"
        size="icon"
        className="size-10 rounded-xl border-slate-200 bg-card text-slate-600 shadow-none hover:bg-slate-50 hover:text-slate-900 md:hidden dark:border-border dark:text-muted-foreground dark:hover:bg-muted dark:hover:text-foreground [&_svg:not([class*='size-'])]:size-5"
        aria-label={t('search.label')}
        aria-keyshortcuts={SHORTCUT.aria}
        onClick={() => setOpen(true)}
      >
        <SearchIcon aria-hidden strokeWidth={1.75} />
      </Button>
      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title={t('search.label')}
        description={t('search.help')}
        showCloseButton={false}
      >
        <CommandInput placeholder={t('search.placeholder')} />
        <CommandList>
          <CommandEmpty>{t('search.empty')}</CommandEmpty>
          {groups.map((group, index) => (
            <CommandGroup
              key={group.label ?? index}
              heading={group.label ? t(group.label) : undefined}
            >
              {group.items.map((item) => (
                <CommandItem
                  key={item.to}
                  value={t(item.label)}
                  onSelect={() => {
                    setOpen(false);
                    void navigate(item.to);
                  }}
                >
                  <item.icon aria-hidden />
                  {t(item.label)}
                </CommandItem>
              ))}
            </CommandGroup>
          ))}
        </CommandList>
      </CommandDialog>
    </>
  );
}
