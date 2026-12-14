import { Button } from '@droppex/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@droppex/ui/components/dropdown-menu';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@droppex/ui/components/sheet';
import { cn } from '@droppex/ui/lib/utils';
import { EllipsisVerticalIcon, type LucideIcon } from 'lucide-react';
import { type ComponentProps, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PHONE_QUERY, useMediaQuery } from '@/shared/hooks/use-media-query';
import { LockableButton } from '@/shared/permissions/guards';

/** Même contour que les champs de saisie (`border-input`), texte `foreground` : bien visible en en-tête de fiche */
const TRIGGER_CLASS =
  "size-11 shrink-0 gap-2 rounded-xl border-input bg-card text-foreground shadow-xs hover:bg-muted hover:text-foreground dark:border-input dark:bg-input/30 dark:hover:bg-muted max-sm:p-0! sm:h-10 sm:w-auto sm:px-3 [&_svg:not([class*='size-'])]:size-5";

export interface MenuAction {
  key: string;
  icon: LucideIcon;
  label: string;
  /** Ligne d'aide sous le libellé (ou raison d'une action désactivée) */
  hint: string;
  disabled?: boolean;
  destructive?: boolean;
  onSelect: () => void;
}

function TriggerButton({ label, ...props }: ComponentProps<typeof Button> & { label: string }) {
  const { t } = useTranslation();
  return (
    <Button variant="outline" className={TRIGGER_CLASS} aria-label={label} {...props}>
      <EllipsisVerticalIcon aria-hidden strokeWidth={2} />
      <span className="text-sm font-semibold max-sm:sr-only">{t('ui:actions.actions')}</span>
    </Button>
  );
}

/** Bouton « Actions » verrouillé (droit manquant), même aspect que le menu ouvert */
export function LockedActionsButton({ lockedReason }: { lockedReason: string }) {
  const { t } = useTranslation();
  return (
    <LockableButton variant="outline" className={TRIGGER_CLASS} lockedReason={lockedReason}>
      <EllipsisVerticalIcon aria-hidden />
      <span className="max-sm:sr-only">{t('ui:actions.actions')}</span>
    </LockableButton>
  );
}

/**
 * Menu « Actions » d'une fiche : menu déroulant sur ordinateur et tablette, feuille en bas de
 * l'écran sur téléphone (grandes cibles tactiles, chaque action expliquée, actions sensibles à
 * part). À placer dans un `PageHeader inlineActions`.
 */
export function ActionsMenu({
  label,
  name,
  groups,
}: {
  /** Nom accessible du bouton, qui nomme l'objet (« Actions du circuit SOU-02 ») */
  label: string;
  /** Objet rappelé sous le titre de la feuille mobile */
  name: string;
  groups: MenuAction[][];
}) {
  const { t } = useTranslation();
  const phone = useMediaQuery(PHONE_QUERY);
  const baseId = useId();
  const ids = (key: string) => ({
    'aria-labelledby': `${baseId}-${key}-label`,
    'aria-describedby': `${baseId}-${key}-hint`,
  });
  const [sheetOpen, setSheetOpen] = useState(false);

  if (phone) {
    return (
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetTrigger asChild>
          <TriggerButton label={label} />
        </SheetTrigger>
        <SheetContent
          side="bottom"
          closeLabel={t('common:close')}
          className="max-h-[85dvh] gap-0 overflow-y-auto rounded-t-2xl pb-[max(1rem,env(safe-area-inset-bottom))]"
        >
          <span
            aria-hidden
            className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-muted-foreground/30"
          />
          <SheetHeader className="pb-2 text-start">
            <SheetTitle>{t('ui:actions.actions')}</SheetTitle>
            <SheetDescription className="truncate">{name}</SheetDescription>
          </SheetHeader>
          {groups.map((group, index) => (
            <div key={index} className={cn('px-2', index > 0 && 'mt-2 border-t pt-2')} role="group">
              {group.map((action) => (
                <button
                  key={action.key}
                  type="button"
                  {...ids(action.key)}
                  disabled={action.disabled}
                  onClick={() => {
                    setSheetOpen(false);
                    action.onSelect();
                  }}
                  className={cn(
                    'flex min-h-14 w-full items-center gap-3 rounded-xl px-3 py-2 text-start transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:bg-muted disabled:pointer-events-none disabled:opacity-50',
                    action.destructive && 'text-destructive',
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      'flex size-10 shrink-0 items-center justify-center rounded-xl',
                      action.destructive ? 'bg-destructive/10' : 'bg-muted',
                    )}
                  >
                    <action.icon className="size-5" />
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span id={`${baseId}-${action.key}-label`} className="text-sm font-medium">
                      {action.label}
                    </span>
                    <span
                      id={`${baseId}-${action.key}-hint`}
                      className={cn(
                        'text-xs',
                        action.destructive ? 'text-destructive/80' : 'text-muted-foreground',
                      )}
                    >
                      {action.hint}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          ))}
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <TriggerButton label={label} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
          {t('ui:actions.actions')}
        </DropdownMenuLabel>
        {groups.map((group, index) => (
          <DropdownMenuGroup key={index}>
            {index > 0 && <DropdownMenuSeparator />}
            {group.map((action) => (
              <DropdownMenuItem
                key={action.key}
                {...ids(action.key)}
                className="items-start py-2"
                disabled={action.disabled}
                variant={action.destructive ? 'destructive' : 'default'}
                onSelect={action.onSelect}
              >
                <action.icon aria-hidden className="mt-0.5" />
                <span className="flex min-w-0 flex-col">
                  <span id={`${baseId}-${action.key}-label`}>{action.label}</span>
                  <span
                    id={`${baseId}-${action.key}-hint`}
                    className={cn(
                      'truncate text-xs',
                      action.destructive ? 'text-destructive/80' : 'text-muted-foreground',
                    )}
                  >
                    {action.hint}
                  </span>
                </span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
