import {
  branchesDelete,
  getBranchesGetQueryKey,
  useCircuitsList,
  type Branch,
} from '@droppex/api-client';
import { isApiProblem } from '@droppex/api-client/http';
import { useQueryClient } from '@tanstack/react-query';
import { PencilIcon, Trash2Icon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { API_PATHS, invalidatePaths } from '@/shared/api/invalidate';
import { ActionsMenu, LockedActionsButton } from '@/shared/components/actions-menu';
import { ConfirmDialog } from '@/shared/components/confirm-dialog';
import { DeleteCodeConfirm } from '@/shared/components/delete-code-confirm';
import { fieldErrorMessage, problemCode } from '@/shared/errors';
import { useDeleteCode } from '@/shared/hooks/use-delete-code';
import { FEATURES } from '@/shared/permissions/permissions';
import { useCan } from '@/shared/permissions/use-can';
import { BranchDialog } from './branch-dialog';

type Pending = 'edit' | 'delete' | null;

/**
 * Menu « Actions » de la fiche d'une agence, le même que celui d'un compte : « Modifier l'agence »,
 * puis, à part, « Supprimer l'agence » confirmée par un code recopié (décision n° 68). Verrouillé
 * sans `geo.referential` Validation. Suppression désactivée tant que l'agence a des circuits actifs
 * (connus avec `ops.circuits` Lecture) ; le serveur reste seul juge (`BRANCH_IN_USE`).
 */
export function BranchActionsMenu({ branch }: { branch: Branch }) {
  const { t } = useTranslation('geo');
  const canEdit = useCan(FEATURES.geoReferential, 'APPROVE');
  const canReadCircuits = useCan(FEATURES.circuits, 'READ');
  const circuits = useCircuitsList(
    { branchId: branch.id },
    { query: { staleTime: 60_000, enabled: canEdit && canReadCircuits } },
  );
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const deleteCode = useDeleteCode();
  const [pending, setPending] = useState<Pending>(null);
  const close = () => setPending(null);

  if (!canEdit) {
    return <LockedActionsButton lockedReason={t('branches.actions.locked')} />;
  }

  // La liste ne contient que les circuits non supprimés (décision n° 69)
  const activeCircuits = circuits.data?.length ?? 0;

  return (
    <>
      <ActionsMenu
        label={t('branches.actions.menuLabel', { name: branch.name })}
        name={`${branch.code} · ${branch.name}`}
        groups={[
          [
            {
              key: 'edit',
              icon: PencilIcon,
              label: t('branches.actions.edit'),
              hint: t('branches.actions.editHint'),
              onSelect: () => setPending('edit'),
            },
          ],
          [
            {
              key: 'delete',
              icon: Trash2Icon,
              label: t('branches.actions.delete'),
              hint:
                activeCircuits > 0
                  ? t('branches.actions.deleteBlocked', { count: activeCircuits })
                  : t('branches.actions.deleteHint'),
              disabled: activeCircuits > 0,
              destructive: true,
              onSelect: () => {
                deleteCode.reset();
                setPending('delete');
              },
            },
          ],
        ]}
      />

      <BranchDialog open={pending === 'edit'} branch={branch} onClose={close} />

      <ConfirmDialog
        open={pending === 'delete'}
        onOpenChange={(open) => !open && close()}
        destructive
        icon={Trash2Icon}
        title={t('branches.deleteDialog.title')}
        description={t('branches.deleteDialog.description', {
          name: branch.name,
          code: branch.code,
        })}
        confirmLabel={t('branches.deleteDialog.confirm')}
        pendingLabel={t('branches.deleteDialog.pending')}
        confirmDisabled={!deleteCode.matches}
        onReload={() => void invalidatePaths(queryClient, API_PATHS.branches)}
        errorAction={(error) =>
          problemCode(error) === 'BRANCH_IN_USE' && isApiProblem(error) && error.errors?.length ? (
            <div className="rounded-lg border bg-muted/40 p-3 text-sm">
              <p className="font-medium">{t('branches.deleteDialog.inUse')}</p>
              <ul className="mt-1 list-disc space-y-1 ps-5 text-muted-foreground">
                {error.errors.map((reason) => (
                  <li key={reason.code ?? reason.path}>{fieldErrorMessage(t, reason)}</li>
                ))}
              </ul>
            </div>
          ) : null
        }
        onConfirm={async () => {
          await branchesDelete(branch.id, { version: branch.version });
          queryClient.removeQueries({ queryKey: getBranchesGetQueryKey(branch.id) });
          void invalidatePaths(queryClient, API_PATHS.branches, API_PATHS.circuits);
          toast.success(t('branches.deleteDialog.deleted', { name: branch.name }));
          void navigate('/geo/branches');
        }}
      >
        <DeleteCodeConfirm
          code={deleteCode.code}
          typed={deleteCode.typed}
          onTypedChange={deleteCode.setTyped}
        />
      </ConfirmDialog>
    </>
  );
}
