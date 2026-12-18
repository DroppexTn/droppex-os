import { authPassword } from '@droppex/api-client';
import { AuthPasswordBody } from '@droppex/api-client/zod';
import { APP_LANGUAGES, type Language } from '@droppex/i18n';
import { Badge } from '@droppex/ui/components/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@droppex/ui/components/select';
import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRoundIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { endSession } from '@/shared/auth/session';
import { useMe } from '@/shared/auth/use-me';
import { Field } from '@/shared/components/field';
import { FormSection } from '@/shared/components/form-section';
import { PageHeader } from '@/shared/components/page-header';
import { PasswordInput } from '@/shared/components/password-input';
import { ProblemAlert } from '@/shared/components/states';
import { SubmitButton } from '@/shared/components/submit-button';
import { WeakPasswordWarning } from '@/shared/components/weak-password-warning';
import { passwordHints, passwordReasons } from '@/shared/forms/password-hints';
import { MfaStatus } from '@/shared/components/mfa-status';
import { OfferPill } from '@/shared/components/offer-pill';
import { applyServerFieldErrors, problemCode } from '@/shared/errors';
import { useFormErrorFocus } from '@/shared/forms/focus-first-error';
import { formatPhone } from '@/shared/format';
import { useLanguageChange } from '@/shared/hooks/use-language';
import { APP_NAME } from '@/shared/i18n';
import { ScreenLockCard } from './screen-lock-card';

/**
 * Mon compte (modèle A-08 du guide UI/UX : cartes empilées en max-w-4xl). Pas de périmètre : un
 * client ne voit que son compte. Raison sociale, offre et RIB viendront avec le module `accounts`
 * côté portail (DS-03 §2 « Settings », question n° 91).
 */
export function AccountPage() {
  const { t } = useTranslation('account');
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        title={t('title')}
        documentTitle={t('title')}
        description={t('portal:account.description')}
        breadcrumbs={[{ label: t('nav:home'), to: '/' }, { label: t('title') }]}
      />
      <IdentityCard />
      <ScreenLockCard />
      <PasswordCard />
      <LanguageCard />
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 py-3 sm:grid-cols-3 sm:gap-4">
      <dt className="text-xs font-semibold text-muted-foreground uppercase tracking-wide sm:pt-0.5">
        {label}
      </dt>
      <dd className="text-sm sm:col-span-2">{children}</dd>
    </div>
  );
}

function IdentityCard() {
  const { t } = useTranslation('account');
  const me = useMe();
  return (
    <FormSection title={t('identity.title')} description={t('portal:account.identity.description')}>
      <dl className="-my-3 divide-y">
        <Row label={t('identity.name')}>{me.displayName}</Row>
        <Row label={t('identity.email')}>{me.email ?? <Empty />}</Row>
        <Row label={t('identity.phone')}>
          {me.phone ? <bdi dir="ltr">{formatPhone(me.phone)}</bdi> : <Empty />}
        </Row>
        {me.account && (
          <>
            <Row label={t('portal:account.identity.business')}>{me.account.businessName}</Row>
            <Row label={t('portal:account.identity.offer')}>
              <OfferPill offer={me.account.offer} />
            </Row>
          </>
        )}
        <Row label={t('portal:account.identity.role')}>
          <span className="flex flex-wrap gap-1.5">
            {me.roles.map((role) => (
              <Badge key={role.name} variant="secondary">
                {role.name}
              </Badge>
            ))}
          </span>
        </Row>
        <Row label={t('identity.mfa')}>
          <MfaStatus enabled={me.mfaRequired} />
        </Row>
      </dl>
    </FormSection>
  );
}

function Empty() {
  const { t } = useTranslation();
  return <span className="text-muted-foreground">{t('ui:empty')}</span>;
}

function LanguageCard() {
  const { t, i18n } = useTranslation('account');
  const changeLanguage = useLanguageChange();
  return (
    <FormSection title={t('language.title')} description={t('language.description')}>
      <Select
        value={i18n.language}
        onValueChange={(value) => void changeLanguage(value as Language)}
      >
        <SelectTrigger className="w-full sm:w-64" aria-label={t('common:language')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {APP_LANGUAGES[APP_NAME].map((language) => (
            <SelectItem key={language} value={language} lang={language}>
              {t(`common:languages.${language}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FormSection>
  );
}

const PasswordFormSchema = AuthPasswordBody.extend({ confirmPassword: z.string() }).refine(
  (values) => values.newPassword === values.confirmPassword,
  { path: ['confirmPassword'], params: { mismatch: true } },
);
type PasswordFormValues = z.input<typeof PasswordFormSchema>;
const PASSWORD_FIELDS = ['currentPassword', 'newPassword', 'confirmPassword'] as const;

/** Changement de mot de passe : toutes les sessions sont fermées ensuite (décision n° 50). */
function PasswordCard() {
  const { t } = useTranslation('account');
  // Décision n° 60 : règle de ses mots de passe (faibles permis : avertissement sans blocage)
  const { passwordPolicy: policy, email, phone } = useMe();
  const [error, setError] = useState<unknown>(null);
  const form = useForm<PasswordFormValues>({
    resolver: zodResolver(PasswordFormSchema),
    mode: 'onTouched',
    shouldFocusError: false,
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });
  const { errors, isSubmitting } = form.formState;
  const { formRef, focusFirstError } = useFormErrorFocus();
  const newPassword = useWatch({ control: form.control, name: 'newPassword' });
  // La confirmation déjà saisie suit le nouveau mot de passe : « ne correspond pas » part dès qu'ils concordent
  useEffect(() => {
    if (form.getFieldState('confirmPassword').isTouched || form.formState.isSubmitted) {
      void form.trigger('confirmPassword');
    }
  }, [newPassword, form]);
  const hints = policy.weakAllowed
    ? passwordHints(newPassword, {
        recommendedLength: policy.recommendedLength,
        identifiers: [email, phone],
      })
    : [];

  const submit = form.handleSubmit(async ({ currentPassword, newPassword }) => {
    setError(null);
    try {
      const { passwordWarnings } = await authPassword({ currentPassword, newPassword });
      if (passwordWarnings.length > 0) {
        toast.warning(
          t('ui:weakPassword.accepted', {
            reasons: passwordReasons(t, passwordWarnings, policy.recommendedLength),
          }),
        );
      }
      await endSession('PASSWORD_CHANGED');
    } catch (caught) {
      if (problemCode(caught) === 'AUTH_INVALID_CREDENTIALS') {
        form.setError('currentPassword', { message: t('password.wrongCurrent') });
      } else if (!applyServerFieldErrors(t, caught, form.setError, PASSWORD_FIELDS)) {
        setError(caught);
      }
      focusFirstError();
    }
  }, focusFirstError);

  const confirmError = errors.confirmPassword
    ? errors.confirmPassword.type === 'custom'
      ? t('password.mismatch')
      : errors.confirmPassword.message
    : undefined;

  return (
    <form ref={formRef} onSubmit={(event) => void submit(event)} noValidate>
      <FormSection title={t('password.title')} description={t('password.description')}>
        {error !== null && <ProblemAlert error={error} />}
        {/* Même grille pour les trois champs : largeurs et boutons alignés */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label={t('password.current')} required error={errors.currentPassword?.message}>
            {(control) => (
              <PasswordInput
                {...control}
                {...form.register('currentPassword')}
                autoComplete="current-password"
              />
            )}
          </Field>
        </div>
        <div className="grid grid-cols-1 items-start gap-4 border-t pt-4 md:grid-cols-2">
          <div className="space-y-2">
            <Field
              label={t('password.new')}
              required
              error={errors.newPassword?.message}
              help={
                policy.weakAllowed
                  ? t('password.weakAllowed', { min: policy.minLength })
                  : `${t('password.help')} ${t('password.min', { min: policy.minLength })}`
              }
            >
              {(control) => (
                <PasswordInput
                  {...control}
                  {...form.register('newPassword')}
                  autoComplete="new-password"
                />
              )}
            </Field>
            <WeakPasswordWarning hints={hints} recommendedLength={policy.recommendedLength} />
          </div>
          <Field label={t('password.confirm')} required error={confirmError}>
            {(control) => (
              <PasswordInput
                {...control}
                {...form.register('confirmPassword')}
                autoComplete="new-password"
              />
            )}
          </Field>
        </div>
        <div className="flex justify-end border-t pt-4">
          <SubmitButton
            className="w-full sm:w-auto"
            pending={isSubmitting}
            pendingLabel={t('password.submitting')}
            icon={<KeyRoundIcon aria-hidden />}
          >
            {t('password.submit')}
          </SubmitButton>
        </div>
      </FormSection>
    </form>
  );
}
