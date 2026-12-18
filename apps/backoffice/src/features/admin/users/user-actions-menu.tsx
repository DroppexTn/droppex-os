import {
  adminUsersDelete,
  adminUsersDisable,
  adminUsersEnable,
  adminUsersIssueCredentials,
  getAdminUsersGetQueryKey,
  type AdminUser,
} from '@droppex/api-client';
import { Button } from '@droppex/ui/components/button';
import { useQueryClient } from '@tanstack/react-query';
import {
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
import { API_PATHS } from '@/shared/api/invalidate';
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
import { loginIdentifier } from '@/shared/phone/phone';
import { useUserCache } from './use-user-cache';

type Pending = 'email' | 'copy' | 'status' | 'delete' | null;

/**
 * Menu « Actions » de la fiche d'un compte (décision n° 61) : accès envoyés par e-mail ou copiés
 * (nouveau mot de passe provisoire, sessions fermées), désactivation ou réactivation, suppression
 * confirmée par un code recopié. Absent sur son propre compte ; verrouillé sans `access` Édition.
 */
export function UserActionsMenu({ user }: { user: AdminUser }) {
  const { t, i18n } = useTranslation('access');
  const canWrite = useCan(FEATURES.access, 'WRITE');
  const cache = useUserCache();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [pending, setPending] = useState<Pending>(null);
  const [shared, setShared] = useState<SharedCredentials | null>(null);
  // Code de confirmation de la suppression, tiré au hasard à chaque ouverture (décision n° 61)
  const deleteCode = useDeleteCode();
  const active = user.status === 'ACTIVE';
  // Message écrit dans la langue du compte (décision n° 47)
  const shareOf = (account: AdminUser, password: string): SharedCredentials => ({
    title: t('users.actions.share.title', { name: account.displayName }),
    message: i18n.getFixedT(account.locale, 'access')('users.actions.share.message', {
      name: account.displayName,
      identifier: loginIdentifier(account.email, account.phone),
      password,
      url: `${window.location.origin}/login`,
      interpolation: { escapeValue: false },
    }),
    phone: account.phone,
  });
  const close = () => setPending(null);

  if (!canWrite) {
    return (
      <LockedActionsButton lockedReason={t('ui:lock.requires', { level: t('levels.WRITE') })} />
    );
  }

  const openDelete = () => {
    deleteCode.reset();
    setPending('delete');
  };

  return (
    <>
      <ActionsMenu
        label={t('users.actions.menuLabel', { name: user.displayName })}
        name={user.displayName}
        groups={[
          [
            {
              key: 'email',
              icon: MailIcon,
              label: t('users.actions.sendEmail'),
              hint: user.email ? user.email : t('users.actions.noEmail'),
              disabled: !user.email,
              onSelect: () => setPending('email'),
            },
            {
              key: 'copy',
              icon: CopyIcon,
              label: t('users.actions.copy'),
              hint: t('users.actions.copyHint'),
              onSelect: () => setPending('copy'),
            },
          ],
          [
            {
              key: 'status',
              icon: active ? CircleSlashIcon : CircleCheckIcon,
              label: active ? t('users.actions.disable') : t('users.actions.enable'),
              hint: active ? t('users.actions.disableHint') : t('users.actions.enableHint'),
              onSelect: () => setPending('status'),
            },
            {
              key: 'delete',
              icon: Trash2Icon,
              label: t('users.actions.deleteItem'),
              hint: t('users.actions.deleteHint'),
              destructive: true,
              onSelect: openDelete,
            },
          ],
        ]}
      />

      <ConfirmDialog
        open={pending === 'email'}
        onOpenChange={(open) => !open && close()}
        icon={MailIcon}
        title={t('users.actions.email.title')}
        description={t('users.actions.email.description', {
          name: user.displayName,
          email: user.email ?? '',
        })}
        confirmLabel={t('users.actions.email.confirm')}
        pendingLabel={t('users.actions.email.pending')}
        onReload={() => void cache.reload(user.id)}
        errorAction={(error) =>
          problemCode(error) === 'CREDENTIALS_EMAIL_FAILED' ? (
            <Button variant="outline" className="w-full" onClick={() => setPending('copy')}>
              <CopyIcon aria-hidden />
              {t('users.actions.email.copyInstead')}
            </Button>
          ) : null
        }
        onConfirm={async () => {
          const result = await adminUsersIssueCredentials(user.id, {
            version: user.version,
            delivery: 'EMAIL',
          });
          cache.store(result.user);
          toast.success(t('users.actions.email.sent', { email: user.email ?? '' }));
        }}
      >
        <CredentialsNote />
      </ConfirmDialog>

      <ConfirmDialog
        open={pending === 'copy'}
        onOpenChange={(open) => !open && close()}
        icon={KeyRoundIcon}
        title={t('users.actions.generate.title')}
        description={t('users.actions.generate.description', { name: user.displayName })}
        confirmLabel={t('users.actions.generate.confirm')}
        pendingLabel={t('users.actions.generate.pending')}
        onReload={() => void cache.reload(user.id)}
        onConfirm={async () => {
          const result = await adminUsersIssueCredentials(user.id, {
            version: user.version,
            delivery: 'COPY',
          });
          cache.store(result.user);
          if (result.password) setShared(shareOf(result.user, result.password));
        }}
      >
        <CredentialsNote />
      </ConfirmDialog>

      <ConfirmDialog
        open={pending === 'status'}
        onOpenChange={(open) => !open && close()}
        destructive={active}
        icon={active ? CircleSlashIcon : CircleCheckIcon}
        title={active ? t('users.security.disableTitle') : t('users.security.enableTitle')}
        description={
          active
            ? t('users.security.disableDescription', { name: user.displayName })
            : t('users.security.enableDescription', { name: user.displayName })
        }
        confirmLabel={active ? t('users.security.disableAction') : t('users.security.enableAction')}
        pendingLabel={active ? t('users.security.disabling') : t('users.security.enabling')}
        onReload={() => void cache.reload(user.id)}
        onConfirm={async () => {
          const updated = active
            ? await adminUsersDisable(user.id, { version: user.version })
            : await adminUsersEnable(user.id, { version: user.version });
          cache.store(updated);
          toast.success(active ? t('users.security.disabled') : t('users.security.enabled'));
        }}
      />

      <ConfirmDialog
        open={pending === 'delete'}
        onOpenChange={(open) => !open && close()}
        destructive
        icon={Trash2Icon}
        title={t('users.actions.deleteDialog.title')}
        description={t('users.actions.deleteDialog.description', { name: user.displayName })}
        confirmLabel={t('users.actions.deleteDialog.confirm')}
        pendingLabel={t('users.actions.deleteDialog.pending')}
        confirmDisabled={!deleteCode.matches}
        onReload={() => void cache.reload(user.id)}
        onConfirm={async () => {
          await adminUsersDelete(user.id, { version: user.version });
          queryClient.removeQueries({ queryKey: getAdminUsersGetQueryKey(user.id) });
          void queryClient.invalidateQueries({
            predicate: (query) =>
              query.queryKey[0] === 'infinite' || query.queryKey[0] === API_PATHS.users,
          });
          toast.success(t('users.actions.deleteDialog.deleted', { name: user.displayName }));
          void navigate('/admin/users');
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
  const { t } = useTranslation('access');
  return (
    <p className="flex gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">
      <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
      {t('users.actions.credentialsNote')}
    </p>
  );
}
