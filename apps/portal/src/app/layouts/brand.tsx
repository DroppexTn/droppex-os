import { DroppexLogo, DroppexMark } from '@droppex/ui/components/droppex-logo';
import { cn } from '@droppex/ui/lib/utils';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

/**
 * Marque Droppex : logo officiel seul (`@droppex/ui`, docs/open-questions.md n° 6), sans
 * texte visible ; le nom de l'espace reste le nom accessible du lien (lecteurs d'écran) et
 * apparaît déjà ailleurs (badge de connexion, titre de l'onglet). `compact` : icône seule,
 * pour la barre collante sur mobile (guide UI/UX §5.2).
 */
export function Brand({ compact = false, className }: { compact?: boolean; className?: string }) {
  const { t } = useTranslation('nav');
  const product = t('portal:product');
  return (
    <Link
      to="/"
      aria-label={`Droppex ${product}`}
      className={cn(
        'flex items-center justify-center rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        compact ? 'size-11' : 'h-8',
        className,
      )}
    >
      {compact ? (
        <DroppexMark title={null} className="size-9" />
      ) : (
        <DroppexLogo title={null} className="h-6" />
      )}
    </Link>
  );
}
