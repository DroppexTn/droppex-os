import {
  adminUsersDisable,
  adminUsersEnable,
  adminUsersResetPassword,
  adminUsersRevokeSessions,
  adminUsersSetMfa,
  type AdminUser,
  useAdminRolesList,
} from '@droppex/api-client';
import { formatDateTime, type Language } from '@droppex/i18n';
import { Button } from '@droppex/ui/components/button';
import { zodResolver } from '@hookform/resolvers/zod';
import { AdminUsersResetPasswordBody } from '@droppex/api-client/zod';
import { CircleCheckIcon, CircleSlashIcon, KeyRoundIcon, LogOutIcon, SaveIcon } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { ConfirmDialog } from '@/shared/components/confirm-dialog';
import { Field } from '@/shared/components/field';
import { FormSection } from '@/shared/components/form-section';
import { MfaStatus } from '@/shared/components/mfa-status';
import { PasswordInput } from '@/shared/components/password-input';
import { ProblemAlert } from '@/shared/components/states';
import { SubmitButton } from '@/shared/components/submit-button';
import { applyServerFieldErrors } from '@/shared/errors';
import { FEATURES } from '@/shared/permissions/permissions';
import { LockableButton } from '@/shared/permissions/guards';
import { useCan } from '@/shared/permissions/use-can';
import { MfaSwitch } from './mfa-switch';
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

function PasswordSection({ user, lockedReason }: { user: AdminUser; lockedReason: string | null }) {
  const { t } = useTranslation('access');
  const cache = useUserCache();
  const [error, setError] = useState<unknown>(null);
  const form = useForm<z.infer<typeof ResetSchema>>({
    resolver: zodResolver(ResetSchema),
    defaultValues: { password: '' },
  });
  const submit = form.handleSubmit(async ({ password }) => {
    setError(null);
    try {
      cache.store(await adminUsersResetPassword(user.id, { version: user.version, password }));
      form.reset();
      toast.success(t('users.passwordReset', { name: user.displayName }));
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
        <Field
          label={t('users.form.newPassword')}
          required
          error={form.formState.errors.password?.message}
          className="flex-1"
        >
          {(control) => (
            <PasswordInput
              {...control}
              {...form.register('password')}
              autoComplete="new-password"
              onGenerate={(password) =>
                form.setValue('password', password, { shouldDirty: true, shouldValidate: true })
              }
              disabled={Boolean(lockedReason)}
            />
          )}
        </Field>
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
