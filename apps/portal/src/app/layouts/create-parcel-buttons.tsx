import { Button } from '@droppex/ui/components/button';
import { PackagePlusIcon, RepeatIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useMe } from '@/shared/auth/use-me';
import { Hint } from '@/shared/components/hint';
import { FEATURES, hasLevel } from '@/shared/permissions/permissions';

/**
 * Boutons de création de l'en-tête (DS-03 §3.1) : « + Créer colis » et « Créer colis + Échange »,
 * avec `parcels` Édition seulement (DS-04 §3.1 ligne 3). Sous 1024 px, un seul bouton icône :
 * l'écran de création propose les deux services.
 */
export function CreateParcelButtons() {
  const { t } = useTranslation('portal');
  const me = useMe();
  if (!hasLevel(me.permissions, FEATURES.parcels, 'WRITE')) return null;
  return (
    <div className="flex items-center gap-2">
      <Hint label={t('parcels.create.title')}>
        <Button asChild size="icon" className="size-11 lg:hidden">
          <Link to="/parcels/new" aria-label={t('parcels.create.title')}>
            <PackagePlusIcon aria-hidden />
          </Link>
        </Button>
      </Hint>
      <Button asChild className="max-lg:hidden">
        <Link to="/parcels/new">
          <PackagePlusIcon aria-hidden />
          {t('parcels.createButton')}
        </Link>
      </Button>
      <Button asChild variant="outline" className="max-lg:hidden">
        <Link to="/parcels/new?service=DELIVERY_EXCHANGE">
          <RepeatIcon aria-hidden />
          {t('parcels.createExchangeButton')}
        </Link>
      </Button>
    </div>
  );
}
