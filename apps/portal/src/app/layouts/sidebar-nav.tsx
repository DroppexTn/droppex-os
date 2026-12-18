import { Tooltip, TooltipContent, TooltipTrigger } from '@droppex/ui/components/tooltip';
import { cn } from '@droppex/ui/lib/utils';
import { LockIcon } from 'lucide-react';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, useMatch } from 'react-router';
import { useMe } from '@/shared/auth/use-me';
import { Hint } from '@/shared/components/hint';
import { allowedNavigation, type VisibleNavItem } from './navigation';

/**
 * Menu latéral (guide UI/UX §5.1) : élément actif en `primary` plein et `aria-current`.
 * `collapsed` : icônes seules (barre réduite) ; le libellé reste le nom accessible du lien
 * et s'affiche en infobulle au survol et au focus clavier ; les titres de groupe deviennent
 * un trait de séparation. Une fonction Pro Sender chez Dropship Lite porte la pastille « PRO »
 * verrouillée (DS-03 §1.1), avec la raison en infobulle.
 */
export function SidebarNav({
  onNavigate,
  collapsed = false,
}: {
  onNavigate?: () => void;
  collapsed?: boolean;
}) {
  const { t, i18n } = useTranslation('nav');
  const me = useMe();
  const groups = allowedNavigation(me);
  const tooltipSide = i18n.dir() === 'rtl' ? 'left' : 'right';

  return (
    <nav
      aria-label={t('main')}
      className={cn(
        'flex-1 overflow-x-hidden overflow-y-auto px-3 py-4',
        collapsed ? 'space-y-3' : 'space-y-6',
      )}
    >
      {groups.map((group, index) => (
        <div key={group.label ?? index} className="space-y-1">
          {group.label &&
            (collapsed ? (
              <>
                <div aria-hidden className="mx-2 mb-3 border-t" />
                <p className="sr-only">{t(group.label)}</p>
              </>
            ) : (
              <p className="truncate px-3 pb-1 text-xs font-semibold tracking-wide whitespace-nowrap text-muted-foreground uppercase">
                {t(group.label)}
              </p>
            ))}
          <ul className="space-y-1">
            {group.items.map((item) => {
              const label = item.locked
                ? `${t(item.label)} · ${t('portal:pro.badge')}`
                : t(item.label);
              const link = (
                <SidebarLink
                  item={item}
                  label={label}
                  collapsed={collapsed}
                  onNavigate={onNavigate}
                />
              );
              return (
                <li key={item.to}>
                  {collapsed ? (
                    <Tooltip>
                      <TooltipTrigger asChild>{link}</TooltipTrigger>
                      <TooltipContent side={tooltipSide} sideOffset={8}>
                        {label}
                      </TooltipContent>
                    </Tooltip>
                  ) : (
                    link
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/**
 * Entrée du menu. La classe est calculée par `useMatch` et non par la fonction `className`
 * de `NavLink` : l'infobulle (`TooltipTrigger asChild`) fusionne les classes en chaîne et
 * casserait cette fonction (lien sans style, icône invisible). `NavLink` pose toujours
 * `aria-current="page"`. Les propriétés de l'infobulle (ref, événements) sont transmises.
 */
function SidebarLink({
  item,
  label,
  collapsed,
  onNavigate,
  className,
  onClick,
  ...triggerProps
}: Omit<ComponentProps<'a'>, 'href'> & {
  item: VisibleNavItem;
  label: string;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const { t } = useTranslation('portal');
  const isActive = useMatch({ path: item.to, end: item.end ?? false }) !== null;
  return (
    <NavLink
      {...triggerProps}
      to={item.to}
      end={item.end}
      onClick={(event) => {
        onClick?.(event);
        onNavigate?.();
      }}
      className={cn(
        'flex h-11 items-center gap-3 rounded-xl text-sm font-medium whitespace-nowrap md:h-10 transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none',
        className,
        collapsed ? 'justify-center px-0' : 'px-3',
        isActive
          ? 'bg-primary text-primary-foreground shadow-xs'
          : 'text-foreground/80 hover:bg-muted hover:text-foreground',
      )}
    >
      <item.icon className="size-4 shrink-0" aria-hidden />
      <span className={collapsed ? 'sr-only' : 'truncate'}>
        {item.locked ? t('nav:' + item.label) : label}
      </span>
      {item.locked && !collapsed && (
        <Hint label={t('pro.lockedHint')}>
          <span
            className={cn(
              'ms-auto inline-flex h-5 shrink-0 items-center gap-1 rounded-md border px-1.5 text-[10px] font-semibold tracking-wide uppercase',
              isActive
                ? 'border-primary-foreground/40 text-primary-foreground'
                : 'border-brand-300 bg-brand-50 text-brand-700 dark:border-brand-500/40 dark:bg-brand-500/10 dark:text-brand-300',
            )}
          >
            <LockIcon className="size-3" aria-hidden />
            {t('pro.badge')}
          </span>
        </Hint>
      )}
    </NavLink>
  );
}
