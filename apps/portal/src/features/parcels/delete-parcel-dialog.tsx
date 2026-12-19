import { getParcelsListQueryKey, parcelsDelete } from '@droppex/api-client';
import { useQueryClient } from '@tanstack/react-query';
import { Trash2Icon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/shared/components/confirm-dialog';

/** Ce que la suppression doit savoir d'un colis (liste ou fiche) */
export interface DeletableParcel {
  ref: string;
  recipientName: string;
  version: number;
}

/**
 * Suppression d'un brouillon EXCR (DS-03 §5.1, suppression douce décision n° 67) : confirmée, avec
 * la `version` lue (un colis modifié entre-temps répond `409 VERSION_CONFLICT`, un colis déjà
 * expédié `409 PARCEL_NOT_EDITABLE`).
 */
export function DeleteParcelDialog({
  parcel,
  onOpenChange,
  onDeleted,
}: {
  parcel: DeletableParcel | null;
  onOpenChange: (open: boolean) => void;
  onDeleted?: () => void;
}) {
  const { t } = useTranslation('portal');
  const queryClient = useQueryClient();
  return (
    <ConfirmDialog
      open={Boolean(parcel)}
      onOpenChange={onOpenChange}
      destructive
      icon={Trash2Icon}
      title={t('parcels.delete.title', { ref: parcel?.ref ?? '' })}
      description={t('parcels.delete.description', {
        ref: parcel?.ref ?? '',
        name: parcel?.recipientName ?? '',
      })}
      confirmLabel={t('parcels.delete.confirm')}
      pendingLabel={t('parcels.delete.pending')}
      onConfirm={async () => {
        if (!parcel) return;
        await parcelsDelete(parcel.ref, { version: parcel.version });
        await queryClient.invalidateQueries({ queryKey: getParcelsListQueryKey() });
        toast.success(t('parcels.delete.done', { ref: parcel.ref }));
        onDeleted?.();
      }}
    />
  );
}
