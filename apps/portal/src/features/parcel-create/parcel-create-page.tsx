import {
  getParcelsListQueryKey,
  useParcelsFormData,
  type ParcelService,
} from '@droppex/api-client';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';
import { useMe } from '@/shared/auth/use-me';
import { PageHeader } from '@/shared/components/page-header';
import { DetailSkeleton, ErrorState } from '@/shared/components/states';
import { Forbidden } from '@/shared/permissions/guards';
import type { LabelTarget } from '@/shared/labels/labels';
import { PrintLabelsDialog } from '@/shared/labels/print-labels-dialog';
import { FEATURES, hasLevel } from '@/shared/permissions/permissions';
import { ParcelForm } from './parcel-form';

/** Entrée « Créer colis » : l'écran avec `parcels` Édition, le refus sinon (DS-04 §3.1 ligne 3). */
export function ParcelCreateRoute() {
  const me = useMe();
  if (hasLevel(me.permissions, FEATURES.parcels, 'WRITE')) return <ParcelCreatePage />;
  return <Forbidden feature={FEATURES.parcels} level="WRITE" />;
}

/**
 * Créer colis (DS-03 §4, DS-04 §4) : Smart Paste en haut, Destinataire et Expédition côte à côte
 * dès 1024 px, section Pro pour un compte Pro Sender. « Enregistrer » ouvre la fiche ;
 * « Enregistrer et créer un autre » garde le service, la taille, le type et la boutique.
 */
export function ParcelCreatePage() {
  const { t } = useTranslation('portal');
  const { t: tNav } = useTranslation('nav');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const formData = useParcelsFormData();
  // « Enregistrer et imprimer » (DS-03 §4.2) : fenêtre des bordereaux, puis la fiche du colis
  const [printing, setPrinting] = useState<LabelTarget | null>(null);
  // DS-03 §3.1 : « Créer colis + Échange » de l'en-tête présélectionne le service
  const presetService: ParcelService | undefined =
    params.get('service') === 'DELIVERY_EXCHANGE' ? 'DELIVERY_EXCHANGE' : undefined;

  if (formData.isPending) return <DetailSkeleton />;
  if (formData.error || !formData.data)
    return <ErrorState error={formData.error} onRetry={() => void formData.refetch()} />;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title={t('parcels.create.title')}
        documentTitle={t('parcels.create.title')}
        description={t('parcels.create.description')}
        breadcrumbs={[
          { label: tNav('parcels'), to: '/parcels' },
          { label: t('parcels.create.title') },
        ]}
      />
      <ParcelForm
        formData={formData.data}
        presetService={presetService}
        onSaved={(parcel, next) => {
          void queryClient.invalidateQueries({ queryKey: getParcelsListQueryKey() });
          if (next === 'open') void navigate(`/parcels/${parcel.ref}`);
          if (next === 'print')
            setPrinting({
              id: parcel.id,
              ref: parcel.ref,
              cartonsCount: parcel.cartonsCount,
              service: parcel.service,
            });
        }}
      />
      <PrintLabelsDialog
        parcels={printing ? [printing] : null}
        onOpenChange={(open) => {
          if (open || !printing) return;
          const ref = printing.ref;
          setPrinting(null);
          void navigate(`/parcels/${ref}`);
        }}
      />
    </div>
  );
}
