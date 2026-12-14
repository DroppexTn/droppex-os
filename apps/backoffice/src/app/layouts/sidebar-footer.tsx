import { cn } from '@droppex/ui/lib/utils';
import { useTranslation } from 'react-i18next';
import { Pill, PreferencesPill } from '@/shared/components/preferences-pill';
import { usePreferences } from '@/shared/stores/preferences';
import { SidebarToggle } from './sidebar-toggle';

/**
 * Pied de la barre latérale (guide UI/UX §5.1 « Bas de barre latérale ») : pilule de
 * préférences (langue et thème, la même qu'à la connexion) et « Réduire le menu » en fin de
 * ligne, dans une pilule de même style. Menu réduit : la pilule en colonne et la réduction
 * dessous.
 */
export function SidebarFooter({ controls }: { controls: string }) {
  const { i18n } = useTranslation();
  const collapsed = usePreferences((state) => state.sidebarCollapsed);
  // Développé : infobulles au-dessus ; réduit : à côté de la barre.
  const side = collapsed ? (i18n.dir() === 'rtl' ? 'left' : 'right') : 'top';

  return (
    <div
      className={cn(
        'flex shrink-0 items-center gap-2 border-t p-3',
        collapsed ? 'flex-col' : 'justify-between',
      )}
    >
      <PreferencesPill vertical={collapsed} side={side} align={collapsed ? 'end' : 'start'} />
      <Pill>
        <SidebarToggle controls={controls} tooltipSide={side} />
      </Pill>
    </div>
  );
}
