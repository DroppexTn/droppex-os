import {
  adminUsersDisable,
  adminUsersEnable,
  adminUsersResetPassword,
  adminUsersRevokeSessions,
  adminUsersSetMfa,
  adminUsersSetWeakPassword,
  type AdminUser,
  useAdminRolesList,
} from '@droppex/api-client';
import { formatDateTime, type Language } from '@droppex/i18n';
import { Button } from '@droppex/ui/components/button';
import { Label } from '@droppex/ui/components/label';
import { Switch } from '@droppex/ui/components/switch';
import { cn } from '@droppex/ui/lib/utils';
import { zodResolver } from '@hookform/resolvers/zod';
import { AdminUsersResetPasswordBody } from '@droppex/api-client/zod';
import {
  CircleCheckIcon,
  CircleSlashIcon,
  KeyRoundIcon,
  LockIcon,
  LogOutIcon,
  SaveIcon,
  TriangleAlertIcon,
} from 'lucide-react';
import { useId, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { ConfirmDialog } from '@/shared/components/confirm-dialog';
import { Field } from '@/shared/components/field';
import { FormSection } from '@/shared/components/form-section';
import { MfaStatus } from '@/shared/components/mfa-status';
import { PasswordInput } from '@/shared/components/password-input';
import { ProblemAlert } from '@/shared/components/states';
import { StatusPill } from '@/shared/components/status-pill';
import { SubmitButton } from '@/shared/components/submit-button';
import { WeakPasswordWarning } from '@/shared/components/weak-password-warning';
import { passwordHints, passwordReasons } from '@/shared/forms/password-hints';
import { applyServerFieldErrors } from '@/shared/errors';
import { FEATURES } from '@/shared/permissions/permissions';
import { LockableButton } from '@/shared/permissions/guards';
import { useCan } from '@/shared/permissions/use-can';
import { MfaSwitch } from './mfa-switch';
import { usePasswordPolicy } from './weak-password';
import { useUserCache } from './use-user-cache';

/** Sécurité du compte : double authentification, mot de passe, sessions, activation (décision n° 50). */
export function UserSecurityTab({ user, self }: { user: AdminUser; self: boolean }) {
  const { t, i18n } = useTranslation('access');
  const canWrite = useCan(FEATURES.access, 'WRITE');
  const lockedReason = self
    ? t('users.self.short')
    : canWrite
      ? null
      : t('ui:lock.requires', { level: t('levels.WRITE') });
  const language = i18n.language as Language;

  return (
    <div className="max-w-4xl space-y-6">
      <FormSection title={t('users.security.activity')}>
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {t('users.columns.lastLogin')}
            </dt>
            <dd className="mt-1 text-sm">
              {user.lastLoginAt
                ? formatDateTime(new Date(user.lastLoginAt), language)
                : t('users.neverLoggedIn')}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {t('users.security.createdAt')}
            </dt>
            <dd className="mt-1 text-sm">{formatDateTime(new Date(user.createdAt), language)}</dd>
          </div>
        </dl>
      </FormSection>
      <MfaSection key={`mfa-${user.version}`} user={user} lockedReason={lockedReason} />
      <WeakPasswordSection key={`weak-${user.version}`} user={user} lockedReason={lockedReason} />
      <PasswordSection key={`pwd-${user.version}`} user={user} lockedReason={lockedReason} />
      <SessionsAndStatus user={user} lockedReason={lockedReason} />
    </div>
  );
}

function MfaSection({ user, lockedReason }: { user: AdminUser; lockedReason: string | null }) {
  const { t } = useTranslation('access');
  const canApprove = useCan(FEATURES.access, 'APPROVE');
  const cache = useUserCache();
  const roles = useAdminRolesList({ query: { staleTime: 60_000 } });
  const [value, setValue] = useState(user.mfaEnabled);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const roleIds = new Set(user.roles.map((r) => r.id));
  const proposed = (roles.data ?? []).some((r) => roleIds.has(r.id) && r.mfaRequired);

  const save = async () => {
    setPending(true);
    setError(null);
    try {
      cache.store(await adminUsersSetMfa(user.id, { version: user.version, mfaEnabled: value }));
      toast.success(t('users.mfaSaved'));
    } catch (caught) {
      setError(caught);
    } finally {
      setPending(false);
    }
  };

  return (
    <FormSection
      title={t('mfa.title')}
      description={t('mfa.description')}
      aside={<MfaStatus enabled={user.mfaEnabled} />}
    >
      {error !== null && <ProblemAlert error={error} onReload={() => void cache.reload(user.id)} />}
      <MfaSwitch
        checked={value}
        onCheckedChange={setValue}
        proposed={proposed}
        disabled={Boolean(lockedReason)}
        disableLocked={user.mfaEnabled && !canApprove}
        showEnableImpact={!user.mfaEnabled}
      />
      {!lockedReason && (
        <div className="flex justify-end border-t pt-4">
          <Button onClick={() => void save()} disabled={value === user.mfaEnabled || pending}>
            <SaveIcon aria-hidden />
            {pending ? t('ui:actions.saving') : t('ui:actions.save')}
          </Button>
        </div>
      )}
    </FormSection>
  );
}

const ResetSchema = z.object({ password: AdminUsersResetPasswordBody.shape.password });

/**
 * Décision n° 60 : mots de passe faibles autorisés sur le compte (niveau Validation). Seule règle :
 * `weakMinLength` caractères ; le reste en avertissement, pour la réinitialisation et pour la personne.
 */
function WeakPasswordSection({
  user,
  lockedReason,
}: {
  user: AdminUser;
  lockedReason: string | null;
}) {
  const { t } = useTranslation('access');
  const canApprove = useCan(FEATURES.access, 'APPROVE');
  const policy = usePasswordPolicy();
  const cache = useUserCache();
  const id = useId();
  const [value, setValue] = useState(user.weakPasswordAllowed);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const locked = lockedReason ?? (canApprove ? null : t('users.security.weakPassword.locked'));

  const save = async () => {
    setPending(true);
    setError(null);
    try {
      cache.store(
        await adminUsersSetWeakPassword(user.id, {
          version: user.version,
          weakPasswordAllowed: value,
        }),
      );
      toast.success(t('users.security.weakPassword.saved'));
    } catch (caught) {
      setError(caught);
    } finally {
      setPending(false);
    }
  };

  return (
    <FormSection
      title={t('users.security.weakPassword.title')}
      description={
        policy
          ? t('users.security.weakPassword.description', { weak: policy.weakMinLength })
          : t('users.security.weakPassword.descriptionNoValues')
      }
      aside={
        user.weakPasswordAllowed && (
          <StatusPill tone="warning" icon={<TriangleAlertIcon aria-hidden />}>
            {t('users.weakPassword.lessSecure')}
          </StatusPill>
        )
      }
    >
      {error !== null && <ProblemAlert error={error} onReload={() => void cache.reload(user.id)} />}
      <div
        className={cn(
          'flex items-start justify-between gap-4 rounded-xl border p-4 transition-colors duration-150',
          value && 'border-warning/50 bg-warning/5',
        )}
      >
        <div className="space-y-1">
          <Label htmlFor={id} className="text-sm font-medium">
            {t('users.security.weakPassword.switchLabel')}
          </Label>
          {locked ? (
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <LockIcon className="size-3" aria-hidden />
              {locked}
            </p>
          ) : (
            value !== user.weakPasswordAllowed && (
              <p className="text-xs text-muted-foreground" role="status">
                {t('users.security.weakPassword.impact')}
              </p>
            )
          )}
        </div>
        <Switch
          id={id}
          checked={value}
          onCheckedChange={setValue}
          disabled={Boolean(locked)}
          className="mt-0.5"
        />
      </div>
      {!locked && (
        <div className="flex justify-end border-t pt-4">
          <Button
            onClick={() => void save()}
            disabled={value === user.weakPasswordAllowed || pending}
          >
            <SaveIcon aria-hidden />
            {pending ? t('ui:actions.saving') : t('ui:actions.save')}
          </Button>
        </div>
      )}
    </FormSection>
  );
}

/** Nouveau mot de passe donné par l'administrateur ; suit le réglage du compte (décision n° 60). */
function PasswordSection({ user, lockedReason }: { user: AdminUser; lockedReason: string | null }) {
  const { t } = useTranslation('access');
  const cache = useUserCache();
  const policy = usePasswordPolicy();
  const weak = user.weakPasswordAllowed;
  const [error, setError] = useState<unknown>(null);
  const form = useForm<z.infer<typeof ResetSchema>>({
    resolver: zodResolver(ResetSchema),
    defaultValues: { password: '' },
  });
  const password = useWatch({ control: form.control, name: 'password' });
  const hints =
    weak && policy
      ? passwordHints(password, {
          recommendedLength: policy.minLength,
          identifiers: [user.email, user.phone],
        })
      : [];

  const submit = form.handleSubmit(async ({ password: value }) => {
    setError(null);
    try {
      const saved = await adminUsersResetPassword(user.id, {
        version: user.version,
        password: value,
      });
      cache.store(saved);
      form.reset();
      if (saved.passwordWarnings.length > 0 && policy) {
        toast.warning(
          t('users.security.weakPassword.resetWeak', {
            name: user.displayName,
            reasons: passwordReasons(t, saved.passwordWarnings, policy.minLength),
          }),
        );
      } else {
        toast.success(t('users.passwordReset', { name: user.displayName }));
      }
    } catch (caught) {
      if (!applyServerFieldErrors(t, caught, form.setError, ['password'])) setError(caught);
    }
  });
  return (
    <FormSection
      title={t('users.security.password')}
      description={t('users.security.passwordHelp')}
    >
      {error !== null && <ProblemAlert error={error} onReload={() => void cache.reload(user.id)} />}
      <form
        onSubmit={(event) => void submit(event)}
        noValidate
        className="flex flex-col gap-3 sm:flex-row sm:items-start"
      >
        <div className="min-w-0 flex-1 space-y-2">
          <Field
            label={t('users.form.newPassword')}
            required
            error={form.formState.errors.password?.message}
            help={
              policy &&
              t('users.form.passwordMin', {
                min: weak ? policy.weakMinLength : policy.minLength,
              })
            }
          >
            {(control) => (
              <PasswordInput
                {...control}
                {...form.register('password')}
                autoComplete="new-password"
                onGenerate={(generated) =>
                  form.setValue('password', generated, { shouldDirty: true, shouldValidate: true })
                }
                disabled={Boolean(lockedReason)}
              />
            )}
          </Field>
          {policy && <WeakPasswordWarning hints={hints} recommendedLength={policy.minLength} />}
        </div>
        {lockedReason ? (
          <LockableButton lockedReason={lockedReason} variant="outline" className="sm:mt-6">
            {t('users.security.resetPassword')}
          </LockableButton>
        ) : (
          <SubmitButton
            variant="outline"
            className="sm:mt-6"
            pending={form.formState.isSubmitting}
            pendingLabel={t('users.security.resetting')}
            icon={<KeyRoundIcon aria-hidden />}
          >
            {t('users.security.resetPassword')}
          </SubmitButton>
        )}
      </form>
    </FormSection>
  );
}

function SessionsAndStatus({
  user,
  lockedReason,
}: {
  user: AdminUser;
  lockedReason: string | null;
}) {
  const { t } = useTranslation('access');
  const cache = useUserCache();
  const [confirm, setConfirm] = useState<'sessions' | 'status' | null>(null);
  const active = user.status === 'ACTIVE';

  return (
    <FormSection
      title={t('users.security.sensitive')}
      description={t('users.security.sensitiveHelp')}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-0.5">
          <p className="text-sm font-medium">{t('users.security.sessions')}</p>
          <p className="text-xs text-muted-foreground">{t('users.security.sessionsHelp')}</p>
        </div>
        <LockableButton
          variant="outline"
          lockedReason={lockedReason}
          onClick={() => setConfirm('sessions')}
        >
          <LogOutIcon aria-hidden />
          {t('users.security.revokeSessions')}
        </LockableButton>
      </div>
      <div className="flex flex-col gap-4 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-0.5">
          <p className="text-sm font-medium">
            {active ? t('users.security.disable') : t('users.security.enable')}
          </p>
          <p className="text-xs text-muted-foreground">
            {active ? t('users.security.disableHelp') : t('users.security.enableHelp')}
          </p>
        </div>
        <LockableButton
          variant={active ? 'destructive' : 'default'}
          lockedReason={lockedReason}
          onClick={() => setConfirm('status')}
        >
          {active ? <CircleSlashIcon aria-hidden /> : <CircleCheckIcon aria-hidden />}
          {active ? t('users.security.disableAction') : t('users.security.enableAction')}
        </LockableButton>
      </div>

      <ConfirmDialog
        open={confirm === 'sessions'}
        onOpenChange={(open) => !open && setConfirm(null)}
        icon={LogOutIcon}
        title={t('users.security.revokeTitle')}
        description={t('users.security.revokeDescription', { name: user.displayName })}
        confirmLabel={t('users.security.revokeSessions')}
        pendingLabel={t('users.security.revoking')}
        onConfirm={async () => {
          await adminUsersRevokeSessions(user.id);
          toast.success(t('users.security.revoked'));
        }}
      />
      <ConfirmDialog
        open={confirm === 'status'}
        onOpenChange={(open) => !open && setConfirm(null)}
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
    </FormSection>
  );
}
