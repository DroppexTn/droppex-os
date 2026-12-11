import {
  adminUsersResetPassword,
  adminUsersRevokeSessions,
  adminUsersSetMfa,
  adminUsersSetWeakPassword,
  type AdminUser,
  useAdminRolesList,
} from '@droppex/api-client';
import { formatDateTime, type Language } from '@droppex/i18n';
import { zodResolver } from '@hookform/resolvers/zod';
import { AdminUsersResetPasswordBody } from '@droppex/api-client/zod';
import { KeyRoundIcon, LogOutIcon, SaveIcon, TriangleAlertIcon } from 'lucide-react';
import { useState } from 'react';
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
import { useFormErrorFocus } from '@/shared/forms/focus-first-error';
import { FEATURES } from '@/shared/permissions/permissions';
import { LockableButton } from '@/shared/permissions/guards';
import { useCan } from '@/shared/permissions/use-can';
import { WeakPasswordSwitch } from './weak-password-switch';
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
      <SessionsSection user={user} lockedReason={lockedReason} />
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
      {error !== null && (
        <ProblemAlert
          error={error}
          onReload={() => {
            setError(null);
            void cache.reload(user.id);
          }}
        />
      )}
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
          <SubmitButton
            type="button"
            className="w-full sm:w-auto"
            onClick={() => void save()}
            disabled={value === user.mfaEnabled}
            pending={pending}
            pendingLabel={t('ui:actions.saving')}
            icon={<SaveIcon aria-hidden />}
          >
            {t('ui:actions.save')}
          </SubmitButton>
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
      description={t('users.security.weakPassword.description')}
      aside={
        user.weakPasswordAllowed ? (
          <StatusPill tone="warning" icon={<TriangleAlertIcon aria-hidden />}>
            {t('users.weakPassword.lessSecure')}
          </StatusPill>
        ) : (
          <StatusPill tone="neutral" icon={<KeyRoundIcon aria-hidden />}>
            {t('users.security.weakPassword.statusOff')}
          </StatusPill>
        )
      }
    >
      {error !== null && (
        <ProblemAlert
          error={error}
          onReload={() => {
            setError(null);
            void cache.reload(user.id);
          }}
        />
      )}
      <WeakPasswordSwitch
        checked={value}
        onCheckedChange={setValue}
        weakMinLength={policy?.weakMinLength}
        locked={locked}
        changed={value !== user.weakPasswordAllowed}
      />
      {!locked && (
        <div className="flex justify-end border-t pt-4">
          <SubmitButton
            type="button"
            className="w-full sm:w-auto"
            onClick={() => void save()}
            disabled={value === user.weakPasswordAllowed}
            pending={pending}
            pendingLabel={t('ui:actions.saving')}
            icon={<SaveIcon aria-hidden />}
          >
            {t('ui:actions.save')}
          </SubmitButton>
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
    shouldFocusError: false,
    defaultValues: { password: '' },
  });
  const { formRef, focusFirstError } = useFormErrorFocus();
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
      focusFirstError();
    }
  }, focusFirstError);
  return (
    <FormSection
      title={t('users.security.password')}
      description={t('users.security.passwordHelp')}
    >
      <form ref={formRef} onSubmit={(event) => void submit(event)} noValidate className="space-y-4">
        {error !== null && (
          <ProblemAlert
            error={error}
            onReload={() => {
              setError(null);
              void cache.reload(user.id);
            }}
          />
        )}
        <div className="space-y-2">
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
        <div className="flex justify-end border-t pt-4">
          {lockedReason ? (
            <LockableButton
              lockedReason={lockedReason}
              variant="outline"
              className="w-full sm:w-auto"
            >
              {t('users.security.resetPassword')}
            </LockableButton>
          ) : (
            <SubmitButton
              variant="outline"
              className="w-full sm:w-auto"
              pending={form.formState.isSubmitting}
              pendingLabel={t('users.security.resetting')}
              icon={<KeyRoundIcon aria-hidden />}
            >
              {t('users.security.resetPassword')}
            </SubmitButton>
          )}
        </div>
      </form>
    </FormSection>
  );
}

function SessionsSection({ user, lockedReason }: { user: AdminUser; lockedReason: string | null }) {
  const { t } = useTranslation('access');
  const [confirm, setConfirm] = useState(false);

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
          onClick={() => setConfirm(true)}
        >
          <LogOutIcon aria-hidden />
          {t('users.security.revokeSessions')}
        </LockableButton>
      </div>

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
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
    </FormSection>
  );
}
