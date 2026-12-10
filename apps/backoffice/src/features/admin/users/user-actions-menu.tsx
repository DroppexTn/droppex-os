import {
  adminUsersDelete,
  adminUsersDisable,
  adminUsersEnable,
  adminUsersIssueCredentials,
  getAdminUsersGetQueryKey,
  type AdminUser,
} from '@droppex/api-client';
import { Button } from '@droppex/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@droppex/ui/components/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@droppex/ui/components/dropdown-menu';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@droppex/ui/components/input-otp';
import { Label } from '@droppex/ui/components/label';
import { useQueryClient } from '@tanstack/react-query';
import {
  CircleCheckIcon,
  CircleSlashIcon,
  CopyIcon,
  EllipsisVerticalIcon,
  KeyRoundIcon,
  MailIcon,
  MessageCircleIcon,
  Trash2Icon,
  TriangleAlertIcon,
} from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { API_PATHS } from '@/shared/api/invalidate';
import { ConfirmDialog } from '@/shared/components/confirm-dialog';
import { problemCode } from '@/shared/errors';
import { formatPhone } from '@/shared/format';
import { FEATURES } from '@/shared/permissions/permissions';
import { LockableButton } from '@/shared/permissions/guards';
import { useCan } from '@/shared/permissions/use-can';
import { useUserCache } from './use-user-cache';

type Pending = 'email' | 'copy' | 'status' | 'delete' | null;

const CODE_LENGTH = 6;
const DIGITS = '^\\d+$';

/** Code de confirmation de la suppression, tiré au hasard à chaque ouverture (décision n° 61). */
function randomCode(): string {
  const values = crypto.getRandomValues(new Uint32Array(CODE_LENGTH));
  return Array.from(values, (value) => String(value % 10)).join('');
}

/**
 * Menu « Actions » de la fiche d'un compte (décision n° 61) : accès envoyés par e-mail ou copiés
 * (nouveau mot de passe provisoire, sessions fermées), désactivation ou réactivation, suppression
 * confirmée par un code recopié. Absent sur son propre compte ; verrouillé sans `access` Édition.
 */
export function UserActionsMenu({ user }: { user: AdminUser }) {
  const { t } = useTranslation('access');
  const canWrite = useCan(FEATURES.access, 'WRITE');
  const cache = useUserCache();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [pending, setPending] = useState<Pending>(null);
  const [shared, setShared] = useState<{ password: string; user: AdminUser } | null>(null);
  const [deleteCode, setDeleteCode] = useState('');
  const [typedCode, setTypedCode] = useState('');
  const codeId = useId();
  const active = user.status === 'ACTIVE';
  const close = () => setPending(null);

  if (!canWrite) {
    return (
      <LockableButton
        variant="outline"
        className="h-11 sm:h-9"
        lockedReason={t('ui:lock.requires', { level: t('levels.WRITE') })}
      >
        <EllipsisVerticalIcon aria-hidden />
        <span className="max-sm:sr-only">{t('users.actions.trigger')}</span>
      </LockableButton>
    );
  }

  const openDelete = () => {
    setDeleteCode(randomCode());
    setTypedCode('');
    setPending('delete');
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            className="h-11 sm:h-9"
            aria-label={t('users.actions.menuLabel', { name: user.displayName })}
          >
            <EllipsisVerticalIcon aria-hidden />
            <span className="max-sm:sr-only">{t('users.actions.trigger')}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-72">
          <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
            {t('users.actions.trigger')}
          </DropdownMenuLabel>
          <DropdownMenuItem
            className="min-h-11 sm:min-h-9"
            disabled={!user.email}
            onSelect={() => setPending('email')}
          >
            <MailIcon aria-hidden />
            <span className="flex flex-col">
              <span>{t('users.actions.sendEmail')}</span>
              {!user.email && (
                <span className="text-xs text-muted-foreground">{t('users.actions.noEmail')}</span>
              )}
            </span>
          </DropdownMenuItem>
          <DropdownMenuItem className="min-h-11 sm:min-h-9" onSelect={() => setPending('copy')}>
            <CopyIcon aria-hidden />
            <span className="flex flex-col">
              <span>{t('users.actions.copy')}</span>
              <span className="text-xs text-muted-foreground">{t('users.actions.copyHint')}</span>
            </span>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="min-h-11 sm:min-h-9" onSelect={() => setPending('status')}>
            {active ? <CircleSlashIcon aria-hidden /> : <CircleCheckIcon aria-hidden />}
            {active ? t('users.actions.disable') : t('users.actions.enable')}
          </DropdownMenuItem>
          <DropdownMenuItem
            className="min-h-11 sm:min-h-9"
            variant="destructive"
            onSelect={openDelete}
          >
            <Trash2Icon aria-hidden />
            {t('users.actions.deleteItem')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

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
          if (result.password) setShared({ password: result.password, user: result.user });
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
        confirmDisabled={typedCode !== deleteCode}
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
        <div className="space-y-3">
          <p className="flex items-center gap-2 text-sm font-medium text-destructive">
            <TriangleAlertIcon className="size-4 shrink-0" aria-hidden />
            {t('users.actions.deleteDialog.irreversible')}
          </p>
          <div className="space-y-2 rounded-lg border bg-muted/40 p-3">
            <p className="text-sm text-muted-foreground">
              {t('users.actions.deleteDialog.codeLabel')}
            </p>
            <p
              className="font-mono text-2xl font-semibold tracking-[0.4em] select-none"
              dir="ltr"
              data-testid="delete-code"
            >
              {deleteCode}
            </p>
            <Label htmlFor={codeId} className="sr-only">
              {t('users.actions.deleteDialog.codeInput')}
            </Label>
            <InputOTP
              id={codeId}
              maxLength={CODE_LENGTH}
              pattern={DIGITS}
              inputMode="numeric"
              autoComplete="off"
              value={typedCode}
              onChange={setTypedCode}
              aria-label={t('users.actions.deleteDialog.codeInput')}
            >
              <InputOTPGroup dir="ltr">
                {Array.from({ length: CODE_LENGTH }, (_, index) => (
                  <InputOTPSlot key={index} index={index} />
                ))}
              </InputOTPGroup>
            </InputOTP>
            {typedCode.length === CODE_LENGTH && typedCode !== deleteCode && (
              <p className="text-xs text-destructive" role="alert">
                {t('users.actions.deleteDialog.codeMismatch')}
              </p>
            )}
          </div>
        </div>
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

/**
 * Message de connexion prêt à envoyer (WhatsApp ou autre), écrit dans la langue du compte
 * (décision n° 47). Le mot de passe n'est montré qu'ici, une seule fois.
 */
function CredentialsShareDialog({
  shared,
  onClose,
}: {
  shared: { password: string; user: AdminUser } | null;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation('access');
  const messageId = useId();
  const copyRef = useRef<HTMLButtonElement>(null);
  if (!shared) return null;
  const { user, password } = shared;
  const accountT = i18n.getFixedT(user.locale, 'access');
  const message = accountT('users.actions.share.message', {
    name: user.displayName,
    identifier: user.email ?? formatPhone(user.phone),
    password,
    url: `${window.location.origin}/login`,
    interpolation: { escapeValue: false },
  });
  const whatsapp = `https://wa.me/${user.phone ? user.phone.replace(/^\+/, '') : ''}?text=${encodeURIComponent(message)}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      toast.success(t('users.actions.share.copied'));
    } catch {
      toast.error(t('users.actions.share.copyFailed'));
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto sm:max-w-lg"
        onOpenAutoFocus={(event) => {
          // Focus sur « Copier le message », l'action attendue, plutôt que sur le texte
          event.preventDefault();
          copyRef.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{t('users.actions.share.title', { name: user.displayName })}</DialogTitle>
          <DialogDescription>{t('users.actions.share.description')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor={messageId}>{t('users.actions.share.messageLabel')}</Label>
          <textarea
            id={messageId}
            readOnly
            value={message}
            rows={9}
            dir="auto"
            className="field-sizing-content min-h-48 w-full resize-none rounded-lg border bg-muted/40 p-3 text-sm leading-relaxed break-words focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          />
          <p className="flex gap-2 text-xs text-muted-foreground">
            <TriangleAlertIcon className="size-4 shrink-0 text-warning" aria-hidden />
            {t('users.actions.share.once')}
          </p>
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          <Button variant="ghost" className="h-11 sm:h-9" onClick={onClose}>
            {t('users.actions.share.done')}
          </Button>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button asChild variant="outline" className="h-11 sm:h-9">
              <a href={whatsapp} target="_blank" rel="noopener noreferrer">
                <MessageCircleIcon aria-hidden />
                {t('users.actions.share.whatsapp')}
              </a>
            </Button>
            <Button ref={copyRef} className="h-11 sm:h-9" onClick={() => void copy()}>
              <CopyIcon aria-hidden />
              {t('users.actions.share.copy')}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
