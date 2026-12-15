import {
  accountsChangeOffer,
  accountsDelete,
  accountsDisable,
  accountsEnable,
  accountsIssueCredentials,
  type Account,
} from '@droppex/api-client';
import { Button } from '@droppex/ui/components/button';
import {
  ArrowRightLeftIcon,
  CircleCheckIcon,
  CircleSlashIcon,
  CopyIcon,
  KeyRoundIcon,
  MailIcon,
  Trash2Icon,
  TriangleAlertIcon,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { ActionsMenu, LockedActionsButton } from '@/shared/components/actions-menu';
import { ConfirmDialog } from '@/shared/components/confirm-dialog';
import {
  CredentialsShareDialog,
  type SharedCredentials,
} from '@/shared/components/credentials-share-dialog';
import { DeleteCodeConfirm } from '@/shared/components/delete-code-confirm';
import { problemCode } from '@/shared/errors';
import { useDeleteCode } from '@/shared/hooks/use-delete-code';
import { FEATURES } from '@/shared/permissions/permissions';
import { useCan } from '@/shared/permissions/use-can';
import { credentialsMessage } from './credentials-message';
import { useAccountCache } from './use-account-cache';

type Pending = 'email' | 'copy' | 'offer' | 'status' | 'delete' | null;

/**
 * Menu « Actions » de la fiche d'un compte client : accès du propriétaire envoyés par e-mail ou
 * copiés (décision n° 70, `accounts` Édition), changement d'offre Lite ↔ Pro (décision n° 94),
 * désactivation ou réactivation et suppression confirmée par un code recopié (décisions n° 67 et 79),
 * ces trois-là avec `accounts` Validation.
 */
export function AccountActionsMenu({ account }: { account: Account }) {
  const { t } = useTranslation('accounts');
  const canWrite = useCan(FEATURES.accounts, 'WRITE');
  const canApprove = useCan(FEATURES.accounts, 'APPROVE');
  const cache = useAccountCache();
  const navigate = useNavigate();
  const [pending, setPending] = useState<Pending>(null);
  const [shared, setShared] = useState<SharedCredentials | null>(null);
  const deleteCode = useDeleteCode();
  const active = account.status === 'ACTIVE';
  const nextOffer = account.offer === 'LITE' ? 'PRO' : 'LITE';
  const close = () => setPending(null);
  const approveHint = (hint: string) =>
    canApprove ? hint : t('ui:lock.requires', { level: t('access:levels.APPROVE') });

  if (!canWrite) {
    return (
      <LockedActionsButton
        lockedReason={t('ui:lock.requires', { level: t('access:levels.WRITE') })}
      />
    );
  }

  return (
    <>
      <ActionsMenu
        label={t('actions.menuLabel', { name: account.businessName })}
        name={account.businessName}
        groups={[
          [
            {
              key: 'email',
              icon: MailIcon,
              label: t('actions.sendEmail'),
              // Décision n° 98 : sans e-mail, les accès ne peuvent être que copiés
              hint: account.email ?? t('actions.noEmail'),
              disabled: !account.email,
              onSelect: () => setPending('email'),
            },
            {
              key: 'copy',
              icon: CopyIcon,
              label: t('actions.copy'),
              hint: t('actions.copyHint'),
              onSelect: () => setPending('copy'),
            },
          ],
          [
            {
              key: 'offer',
              icon: ArrowRightLeftIcon,
              label: t(`actions.offerTo.${nextOffer}`),
              hint: approveHint(t('actions.offerHint')),
              disabled: !canApprove,
              onSelect: () => setPending('offer'),
            },
            {
              key: 'status',
              icon: active ? CircleSlashIcon : CircleCheckIcon,
              label: active ? t('actions.disable') : t('actions.enable'),
              hint: approveHint(active ? t('actions.disableHint') : t('actions.enableHint')),
              disabled: !canApprove,
              onSelect: () => setPending('status'),
            },
            {
              key: 'delete',
              icon: Trash2Icon,
              label: t('actions.delete'),
              hint: approveHint(t('actions.deleteHint')),
              destructive: true,
              disabled: !canApprove,
              onSelect: () => {
                deleteCode.reset();
                setPending('delete');
              },
            },
          ],
        ]}
      />

      <ConfirmDialog
        open={pending === 'email' && account.email !== null}
        onOpenChange={(open) => !open && close()}
        icon={MailIcon}
        title={t('actions.emailDialog.title')}
        description={t('actions.emailDialog.description', {
          name: account.ownerName,
          email: account.email,
        })}
        confirmLabel={t('actions.emailDialog.confirm')}
        pendingLabel={t('actions.emailDialog.pending')}
        errorAction={(error) =>
          problemCode(error) === 'CREDENTIALS_EMAIL_FAILED' ? (
            <Button variant="outline" className="w-full" onClick={() => setPending('copy')}>
              <CopyIcon aria-hidden />
              {t('actions.emailDialog.copyInstead')}
            </Button>
          ) : null
        }
        onConfirm={async () => {
          await accountsIssueCredentials(account.id, { delivery: 'EMAIL' });
          toast.success(t('actions.emailDialog.sent', { email: account.email }));
        }}
      >
        <CredentialsNote />
      </ConfirmDialog>

      <ConfirmDialog
        open={pending === 'copy'}
        onOpenChange={(open) => !open && close()}
        icon={KeyRoundIcon}
        title={t('actions.copyDialog.title')}
        description={t('actions.copyDialog.description', { name: account.ownerName })}
        confirmLabel={t('actions.copyDialog.confirm')}
        pendingLabel={t('actions.copyDialog.pending')}
        onConfirm={async () => {
          const result = await accountsIssueCredentials(account.id, { delivery: 'COPY' });
          if (result.password) {
            setShared({
              title: t('credentials.title', { name: account.businessName }),
              message: credentialsMessage(account, result.password),
              phone: account.phone1,
            });
          }
        }}
      >
        <CredentialsNote />
      </ConfirmDialog>

      <ConfirmDialog
        open={pending === 'offer'}
        onOpenChange={(open) => !open && close()}
        icon={ArrowRightLeftIcon}
        title={t(`actions.offerDialog.title.${nextOffer}`)}
        description={t(`actions.offerDialog.description.${nextOffer}`, {
          name: account.businessName,
          owner: account.ownerName,
        })}
        confirmLabel={t(`actions.offerTo.${nextOffer}`)}
        pendingLabel={t('actions.offerDialog.pending')}
        onReload={() => void cache.reload(account.id)}
        onConfirm={async () => {
          const updated = await accountsChangeOffer(account.id, {
            offer: nextOffer,
            version: account.version,
          });
          cache.store(updated);
          toast.success(t(`actions.offerDialog.done.${nextOffer}`));
        }}
      />

      <ConfirmDialog
        open={pending === 'status'}
        onOpenChange={(open) => !open && close()}
        destructive={active}
        icon={active ? CircleSlashIcon : CircleCheckIcon}
        title={active ? t('actions.disableDialog.title') : t('actions.enableDialog.title')}
        description={
          active
            ? t('actions.disableDialog.description', { name: account.businessName })
            : t('actions.enableDialog.description', { name: account.businessName })
        }
        confirmLabel={active ? t('actions.disable') : t('actions.enable')}
        pendingLabel={active ? t('actions.disabling') : t('actions.enabling')}
        onReload={() => void cache.reload(account.id)}
        onConfirm={async () => {
          const updated = active
            ? await accountsDisable(account.id, { version: account.version })
            : await accountsEnable(account.id, { version: account.version });
          cache.store(updated);
          toast.success(active ? t('actions.disabled') : t('actions.enabled'));
        }}
      />

      <ConfirmDialog
        open={pending === 'delete'}
        onOpenChange={(open) => !open && close()}
        destructive
        icon={Trash2Icon}
        title={t('actions.deleteDialog.title')}
        description={t('actions.deleteDialog.description', { name: account.businessName })}
        confirmLabel={t('actions.deleteDialog.confirm')}
        pendingLabel={t('actions.deleteDialog.pending')}
        confirmDisabled={!deleteCode.matches}
        onReload={() => void cache.reload(account.id)}
        onConfirm={async () => {
          await accountsDelete(account.id, { version: account.version });
          cache.forget(account.id);
          toast.success(t('actions.deleteDialog.deleted', { name: account.businessName }));
          void navigate('/accounts');
        }}
      >
        <DeleteCodeConfirm
          code={deleteCode.code}
          typed={deleteCode.typed}
          onTypedChange={deleteCode.setTyped}
        />
      </ConfirmDialog>

      <CredentialsShareDialog shared={shared} onClose={() => setShared(null)} />
    </>
  );
}

function CredentialsNote() {
  const { t } = useTranslation('accounts');
  return (
    <p className="flex gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">
      <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
      {t('actions.credentialsNote')}
    </p>
  );
}
