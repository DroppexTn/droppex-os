import { Button } from '@droppex/ui/components/button';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from '@droppex/ui/components/command';
import { useParcelsList } from '@droppex/api-client';
import { LockKeyholeIcon, PackageIcon, SearchIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useMe } from '@/shared/auth/use-me';
import { useDebouncedValue } from '@/shared/hooks/use-debounced-value';
import { isTypingTarget, modShortcut } from '@/shared/keyboard';
import { FEATURES, hasLevel } from '@/shared/permissions/permissions';
import { lockScreen } from '@/shared/screen-lock/screen-lock-store';
import { LockShortcutKeys } from '@/shared/screen-lock/shortcut-keys';
import { paletteGroups } from './navigation';

/** Raccourci affiché selon le poste : ⌘ sur Mac, Ctrl ailleurs (les deux sont acceptés). */
const MOD_K = modShortcut('k');
const SHORTCUT = { label: MOD_K.label, aria: `${MOD_K.aria} /` };

/**
 * Recherche globale (guide UI/UX §5.1 : raccourci `/` ou `Ctrl+K`) : palette de commandes
 * qui ouvre les écrans du portail (menu et en-tête) ; la recherche de colis (S…, nom, téléphone du destinataire,
 * DS-03 §2) viendra avec le module `shipments` (DAT §18).
 */
export function GlobalSearch() {
  const { t } = useTranslation('nav');
  const me = useMe();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const groups = paletteGroups(me);

  // Recherche de colis (DS-03 §2) : S…, nom ou téléphone du destinataire, avec `parcels` Lecture
  const [query, setQuery] = useState('');
  const q = useDebouncedValue(query.trim(), 250);
  const canSearchParcels = hasLevel(me.permissions, FEATURES.parcels, 'READ');
  const parcelSearch = useParcelsList(
    { q, pageSize: 25 },
    { query: { enabled: open && canSearchParcels && q.length >= 2 } },
  );
  const parcelHits = (open && q.length >= 2 && parcelSearch.data?.items) || [];

  // La palette rouverte repart vide : sans cela, la recherche précédente filtrerait encore les écrans
  const changeOpen = (next: boolean) => {
    setOpen(next);
    if (!next) setQuery('');
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const shortcut =
        ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') ||
        (event.key === '/' && !isTypingTarget(event.target));
      if (!shortcut) return;
      event.preventDefault();
      setOpen((value) => !value);
      setQuery('');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <>
      <Button
        variant="outline"
        className="group hidden h-10 w-full max-w-md flex-1 cursor-text justify-start gap-2.5 rounded-xl border-border bg-muted/40 ps-3 pe-2 font-normal text-muted-foreground shadow-none transition-colors hover:border-input hover:bg-card hover:text-foreground md:inline-flex dark:hover:bg-muted"
        aria-label={t('search.label')}
        aria-keyshortcuts={SHORTCUT.aria}
        onClick={() => setOpen(true)}
      >
        <SearchIcon
          className="size-[18px] shrink-0 text-muted-foreground transition-colors group-hover:text-foreground"
          strokeWidth={1.75}
          aria-hidden
        />
        <span className="truncate">{t('search.placeholder')}</span>
        <kbd
          aria-hidden
          className="ms-auto hidden h-6 shrink-0 items-center rounded-md border border-border bg-card px-1.5 font-sans text-xs font-medium text-muted-foreground lg:inline-flex"
        >
          {SHORTCUT.label}
        </kbd>
      </Button>
      <Button
        variant="outline"
        size="icon"
        className="size-11 rounded-xl border-border bg-card text-muted-foreground shadow-none hover:bg-muted hover:text-foreground md:hidden [&_svg:not([class*='size-'])]:size-5"
        aria-label={t('search.label')}
        aria-keyshortcuts={SHORTCUT.aria}
        onClick={() => setOpen(true)}
      >
        <SearchIcon aria-hidden strokeWidth={1.75} />
      </Button>
      <CommandDialog
        open={open}
        onOpenChange={changeOpen}
        title={t('search.label')}
        description={t('search.help')}
        showCloseButton={false}
      >
        <CommandInput
          placeholder={t('search.placeholder')}
          value={query}
          onValueChange={setQuery}
        />
        <CommandList>
          <CommandEmpty>{t('search.empty')}</CommandEmpty>
          {parcelHits.length > 0 && (
            <CommandGroup heading={t('search.parcels')}>
              {parcelHits.map((parcel) => (
                <CommandItem
                  key={parcel.id}
                  value={`${parcel.ref} ${parcel.recipientName} ${parcel.phone1}`}
                  onSelect={() => {
                    changeOpen(false);
                    void navigate(`/parcels/${parcel.ref}`);
                  }}
                >
                  <PackageIcon aria-hidden />
                  <span className="font-mono text-[13px]">{parcel.ref}</span>
                  <span className="truncate text-muted-foreground">{parcel.recipientName}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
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
                    changeOpen(false);
                    void navigate(item.to);
                  }}
                >
                  <item.icon aria-hidden />
                  {t(item.label)}
                  {item.locked && (
                    <span className="ms-auto inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <LockKeyholeIcon className="size-3" aria-hidden />
                      {t('portal:pro.badge')}
                    </span>
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
          ))}
          {me.screenLock.enabled && (
            <CommandGroup heading={t('search.actions')}>
              <CommandItem
                value={t('lock:action')}
                onSelect={() => {
                  changeOpen(false);
                  lockScreen();
                }}
              >
                <LockKeyholeIcon aria-hidden />
                {t('lock:action')}
                <CommandShortcut className="hidden md:inline-flex">
                  <LockShortcutKeys />
                </CommandShortcut>
              </CommandItem>
            </CommandGroup>
          )}
        </CommandList>
      </CommandDialog>
    </>
  );
}
