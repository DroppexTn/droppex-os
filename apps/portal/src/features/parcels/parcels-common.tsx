import type { ParcelSize, ParcelState } from '@droppex/api-client';
import { Badge } from '@droppex/ui/components/badge';
import { useTranslation } from 'react-i18next';
import { Hint } from '@/shared/components/hint';

/**
 * Affichages communs des colis (DS-01 §1 : les codes métier EXCR, LIVR… ne se traduisent jamais ;
 * leur libellé complet vient de `portal:parcels.states`).
 */

/** Référence S… (ou E…, S…-n/N) en chasse fixe, lisible et copiable */
export function ParcelRef({ value }: { value: string }) {
  return <span className="font-mono text-[13px] font-medium tracking-tight">{value}</span>;
}

/** Pastille de l'état : le code du cahier, le libellé complet en infobulle (DS-01 §1) */
export function ParcelStatePill({ state }: { state: ParcelState }) {
  const { t } = useTranslation('portal');
  const label = t(`parcels.states.${state}`);
  return (
    <Hint label={label}>
      <Badge
        variant={state === 'EXCR' ? 'secondary' : 'outline'}
        className="font-mono"
        aria-label={label}
      >
        {state}
      </Badge>
    </Hint>
  );
}

/** Taille déclarée : la lettre du cahier (P, M, G, TG), le libellé complet en infobulle */
export function ParcelSizePill({ size }: { size: ParcelSize }) {
  const { t } = useTranslation('portal');
  const label = t(`parcels.sizes.${size}`);
  return (
    <Hint label={label}>
      <Badge variant="outline" className="font-mono" aria-label={label}>
        {size}
      </Badge>
    </Hint>
  );
}
