import { Button } from '@droppex/ui/components/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@droppex/ui/components/tooltip';
import { cn } from '@droppex/ui/lib/utils';
import { PanelLeftCloseIcon, PanelLeftOpenIcon } from 'lucide-react';
import { useEffect, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { isTypingTarget, modShortcut } from '@/shared/keyboard';
import { usePreferences } from '@/shared/stores/preferences';

const SHORTCUT = modShortcut('b');
/** Le menu se réduit seulement là où il est fixe (≥ 768 px, `md`) ; dessous, c'est un tiroir. */
const FIXED_SIDEBAR = '(min-width: 768px)';

type TooltipSide = ComponentProps<typeof TooltipContent>['side'];

/**
 * Bouton icône seule « Réduire le menu » / « Développer le menu » du pied de la barre latérale
 * (nom accessible et infobulle avec le raccourci), et raccourci Ctrl+B (⌘+B sur Mac) hors des
 * champs de saisie. Le choix est mémorisé sur le poste (`usePreferences`).
 */
export function SidebarToggle({
  controls,
  tooltipSide,
  className,
}: {
  controls: string;
  tooltipSide: TooltipSide;
  className?: string;
}) {
  const { t } = useTranslation('nav');
  const collapsed = usePreferences((state) => state.sidebarCollapsed);
  const toggleSidebar = usePreferences((state) => state.toggleSidebar);
  const label = collapsed ? t('sidebar.expand') : t('sidebar.collapse');
  const Icon = collapsed ? PanelLeftOpenIcon : PanelLeftCloseIcon;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      if (event.key.toLowerCase() !== 'b' || isTypingTarget(event.target)) return;
      if (!window.matchMedia(FIXED_SIDEBAR).matches) return;
      event.preventDefault();
      toggleSidebar();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleSidebar]);

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn(
            'size-8 rounded-lg text-muted-foreground hover:bg-card hover:text-foreground',
            className,
          )}
          aria-label={label}
          aria-expanded={!collapsed}
          aria-controls={controls}
          aria-keyshortcuts={SHORTCUT.aria}
          onClick={toggleSidebar}
        >
          <Icon className="size-[18px] rtl:-scale-x-100" aria-hidden />
        </Button>
      </TooltipTrigger>
      <TooltipContent side={tooltipSide} sideOffset={8}>
        {label} <span className="opacity-70">({SHORTCUT.label})</span>
      </TooltipContent>
    </Tooltip>
  );
}
