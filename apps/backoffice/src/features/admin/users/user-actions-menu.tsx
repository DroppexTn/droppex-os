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
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@droppex/ui/components/dropdown-menu';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@droppex/ui/components/input-otp';
import { Label } from '@droppex/ui/components/label';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@droppex/ui/components/sheet';
import { cn } from '@droppex/ui/lib/utils';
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
  type LucideIcon,
} from 'lucide-react';
import { type ComponentProps, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { API_PATHS } from '@/shared/api/invalidate';
import { ConfirmDialog } from '@/shared/components/confirm-dialog';
import { problemCode } from '@/shared/errors';
import { formatPhone } from '@/shared/format';
import { PHONE_QUERY, useMediaQuery } from '@/shared/hooks/use-media-query';
import { FEATURES } from '@/shared/permissions/permissions';
import { LockableButton } from '@/shared/permissions/guards';
import { useCan } from '@/shared/permissions/use-can';
import { useUserCache } from './use-user-cache';

type Pending = 'email' | 'copy' | 'status' | 'delete' | null;

/** Même apparence que la cloche des notifications de l'en-tête (taille, cadre, couleurs) */
const TRIGGER_CLASS =
  "size-10 shrink-0 gap-2 rounded-xl border-slate-200 bg-card text-slate-600 max-sm:p-0! sm:w-auto shadow-none hover:bg-slate-50 hover:text-slate-900 sm:px-3 dark:border-border dark:text-muted-foreground dark:hover:bg-muted dark:hover:text-foreground [&_svg:not([class*='size-'])]:size-5";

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
        className={TRIGGER_CLASS}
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

interface MenuAction {
  key: string;
  icon: LucideIcon;
  label: string;
  hint: string;
  disabled?: boolean;
  destructive?: boolean;
  onSelect: () => void;
}

function TriggerButton({ label, ...props }: ComponentProps<typeof Button> & { label: string }) {
  const { t } = useTranslation('access');
  return (
    <Button variant="outline" className={TRIGGER_CLASS} aria-label={label} {...props}>
      <EllipsisVerticalIcon aria-hidden strokeWidth={1.75} />
      <span className="text-sm font-medium max-sm:sr-only">{t('users.actions.trigger')}</span>
    </Button>
  );
}

/**
 * Liste des actions : menu déroulant sur ordinateur et tablette, feuille en bas de l'écran sur
 * téléphone (grandes cibles tactiles, chaque action expliquée, actions sensibles à part).
 */
function ActionsMenu({
  label,
  name,
  groups,
}: {
  label: string;
  name: string;
  groups: MenuAction[][];
}) {
  const { t } = useTranslation('access');
  const phone = useMediaQuery(PHONE_QUERY);
  const baseId = useId();
  const ids = (key: string) => ({
    'aria-labelledby': `${baseId}-${key}-label`,
    'aria-describedby': `${baseId}-${key}-hint`,
  });
  const [sheetOpen, setSheetOpen] = useState(false);

  if (phone) {
    return (
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetTrigger asChild>
          <TriggerButton label={label} />
        </SheetTrigger>
        <SheetContent
          side="bottom"
          closeLabel={t('common:close')}
          className="max-h-[85dvh] gap-0 overflow-y-auto rounded-t-2xl pb-[max(1rem,env(safe-area-inset-bottom))]"
        >
          <span
            aria-hidden
            className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-muted-foreground/30"
          />
          <SheetHeader className="pb-2 text-start">
            <SheetTitle>{t('users.actions.trigger')}</SheetTitle>
            <SheetDescription className="truncate">{name}</SheetDescription>
          </SheetHeader>
          {groups.map((group, index) => (
            <div key={index} className={cn('px-2', index > 0 && 'mt-2 border-t pt-2')} role="group">
              {group.map((action) => (
                <button
                  key={action.key}
                  type="button"
                  {...ids(action.key)}
                  disabled={action.disabled}
                  onClick={() => {
                    setSheetOpen(false);
                    action.onSelect();
                  }}
                  className={cn(
                    'flex min-h-14 w-full items-center gap-3 rounded-xl px-3 py-2 text-start transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:bg-muted disabled:pointer-events-none disabled:opacity-50',
                    action.destructive && 'text-destructive',
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      'flex size-10 shrink-0 items-center justify-center rounded-xl',
                      action.destructive ? 'bg-destructive/10' : 'bg-muted',
                    )}
                  >
                    <action.icon className="size-5" />
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span id={`${baseId}-${action.key}-label`} className="text-sm font-medium">
                      {action.label}
                    </span>
                    <span
                      id={`${baseId}-${action.key}-hint`}
                      className={cn(
                        'truncate text-xs',
                        action.destructive ? 'text-destructive/80' : 'text-muted-foreground',
                      )}
                    >
                      {action.hint}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          ))}
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <TriggerButton label={label} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
          {t('users.actions.trigger')}
        </DropdownMenuLabel>
        {groups.map((group, index) => (
          <DropdownMenuGroup key={index}>
            {index > 0 && <DropdownMenuSeparator />}
            {group.map((action) => (
              <DropdownMenuItem
                key={action.key}
                {...ids(action.key)}
                className="items-start py-2"
                disabled={action.disabled}
                variant={action.destructive ? 'destructive' : 'default'}
                onSelect={action.onSelect}
              >
                <action.icon aria-hidden className="mt-0.5" />
                <span className="flex min-w-0 flex-col">
                  <span id={`${baseId}-${action.key}-label`}>{action.label}</span>
                  <span
                    id={`${baseId}-${action.key}-hint`}
                    className={cn(
                      'truncate text-xs',
                      action.destructive ? 'text-destructive/80' : 'text-muted-foreground',
                    )}
                  >
                    {action.hint}
                  </span>
                </span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
