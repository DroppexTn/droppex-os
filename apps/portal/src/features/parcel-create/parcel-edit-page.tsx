import {
  getParcelsFindQueryKey,
  getParcelsListQueryKey,
  getParcelsTimelineQueryKey,
  useParcelsFind,
  useParcelsFormData,
} from '@droppex/api-client';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate, useParams } from 'react-router';
import { useMe } from '@/shared/auth/use-me';
import { PageHeader } from '@/shared/components/page-header';
import { DetailSkeleton, ErrorState } from '@/shared/components/states';
import { Forbidden } from '@/shared/permissions/guards';
import { FEATURES, hasLevel } from '@/shared/permissions/permissions';
import { ParcelForm } from './parcel-form';

/** Entrée « Modifier » : l'écran avec `parcels` Édition, le refus sinon (DAT §10). */
export function ParcelEditRoute() {
  const me = useMe();
  if (hasLevel(me.permissions, FEATURES.parcels, 'WRITE')) return <ParcelEditPage />;
  return <Forbidden feature={FEATURES.parcels} level="WRITE" />;
}

/**
 * Modification d'un brouillon EXCR (DS-03 §5.1) : le même formulaire que la création, avec la
 * `version` lue (409 si le colis a changé entre-temps). Un colis déjà expédié renvoie à sa fiche.
 */
export function ParcelEditPage() {
  const { ref = '' } = useParams();
  const { t } = useTranslation('portal');
  const { t: tNav } = useTranslation('nav');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const parcel = useParcelsFind(ref);
  const formData = useParcelsFormData();

  if (parcel.isPending || formData.isPending) return <DetailSkeleton />;
  if (parcel.error || !parcel.data)
    return <ErrorState error={parcel.error} onRetry={() => void parcel.refetch()} />;
  if (formData.error || !formData.data)
    return <ErrorState error={formData.error} onRetry={() => void formData.refetch()} />;
  // Seul un brouillon EXCR se modifie (le serveur répondrait 409 PARCEL_NOT_EDITABLE)
  if (parcel.data.state !== 'EXCR') return <Navigate to={`/parcels/${ref}`} replace />;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title={t('parcels.edit.title', { ref })}
        documentTitle={t('parcels.edit.title', { ref })}
        description={t('parcels.edit.description')}
        breadcrumbs={[
          { label: tNav('parcels'), to: '/parcels' },
          { label: ref, to: `/parcels/${ref}` },
          { label: t('parcels.edit.crumb') },
        ]}
      />
      <ParcelForm
        formData={formData.data}
        initial={parcel.data}
        onSaved={(saved) => {
          void queryClient.invalidateQueries({ queryKey: getParcelsListQueryKey() });
          void queryClient.invalidateQueries({ queryKey: getParcelsFindQueryKey(saved.ref) });
          void queryClient.invalidateQueries({ queryKey: getParcelsTimelineQueryKey(saved.ref) });
          void navigate(`/parcels/${saved.ref}`);
        }}
      />
    </div>
  );
}
