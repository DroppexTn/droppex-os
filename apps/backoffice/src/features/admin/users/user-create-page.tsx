import {
  adminUsersCreate,
  useAdminRolesList,
  type AdminUser,
  type Audience,
} from '@droppex/api-client';
import { AdminUsersCreateBody } from '@droppex/api-client/zod';
import { Button } from '@droppex/ui/components/button';
import { Input } from '@droppex/ui/components/input';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { CopyIcon, MailIcon, TruckIcon, UserPlusIcon, UserRoundIcon } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import { API_PATHS, invalidatePaths } from '@/shared/api/invalidate';
import { Field, FieldSet } from '@/shared/components/field';
import { FormSection, FormSubsection } from '@/shared/components/form-section';
import {
  CredentialsShareDialog,
  type SharedCredentials,
} from '@/shared/components/credentials-share-dialog';
import { PageHeader } from '@/shared/components/page-header';
import { RadioCards } from '@/shared/components/radio-cards';
import { ProblemAlert } from '@/shared/components/states';
import { SubmitButton } from '@/shared/components/submit-button';
import { UnsavedChangesGuard } from '@/shared/components/unsaved-changes';
import { applyServerFieldErrors, problemCode, problemMessage } from '@/shared/errors';
import { useMe } from '@/shared/auth/use-me';
import { useFormErrorFocus } from '@/shared/forms/focus-first-error';
import { trimmed } from '@/shared/forms/trimmed';
import { loginIdentifier } from '@/shared/phone/phone';
import { fitScopeToKind, scopeMatchesKind } from '@/shared/scope-kind';
import {
  canGrantGlobal,
  rolesForAudience,
  scopeRuleOf,
  toScopes,
  type ScopeValue,
} from './access-rules';
import { MfaSwitch } from './mfa-switch';
import { PhoneInput } from '@/shared/components/phone-input';
import { RolePicker } from './role-picker';
import { ScopeEditor } from './scope-editor';
import { useIdentifierErrors } from './use-identifier-errors';

const AUDIENCES: { value: Audience; icon: typeof UserRoundIcon }[] = [
  { value: 'STAFF', icon: UserRoundIcon },
  { value: 'DRIVER', icon: TruckIcon },
];

/** Codes d'erreur du serveur qui concernent un champ précis (sans `errors[]` : e-mail ou téléphone pris arrivent avec leur champ) */
const CODE_TO_FIELD: Record<string, 'email' | 'roleIds' | 'scope'> = {
  MFA_EMAIL_REQUIRED: 'email',
  CREDENTIALS_EMAIL_MISSING: 'email',
  GRANT_EXCEEDS_OWN_RIGHTS: 'roleIds',
  ROLE_AUDIENCE_MISMATCH: 'roleIds',
  ROLE_NOT_FOUND: 'roleIds',
  SCOPE_EXCEEDS_OWN_SCOPE: 'scope',
  BRANCH_NOT_FOUND: 'scope',
  DRIVER_SCOPE_SINGLE_BRANCH: 'scope',
  SCOPE_NOT_ALLOWED_BY_ROLES: 'scope',
};
const FORM_FIELDS = ['displayName', 'email', 'phone', 'roleIds', 'scope'] as const;

type Delivery = 'EMAIL' | 'COPY';

/** Décision n° 102 : sans e-mail, les accès ne peuvent être que copiés (comme un compte client, n° 98) */
function effectiveDelivery(email: string, delivery: Delivery): Delivery {
  return email.trim() ? delivery : 'COPY';
}

/**
 * Création d'un compte du personnel ou d'un livreur (décision n° 50, `POST /admin/users`) ; mot de
 * passe provisoire généré par le serveur, envoyé par e-mail ou à copier (décision n° 102).
 */
export function UserCreatePage() {
  const { t, i18n } = useTranslation('access');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const audienceId = useId();
  const deliveryId = useId();
  const me = useMe();
  const roles = useAdminRolesList({ query: { staleTime: 60_000 } });
  const [error, setError] = useState<unknown>(null);
  const [shared, setShared] = useState<SharedCredentials | null>(null);

  const schema = useMemo(
    () =>
      z
        .object({
          audience: z.enum(['STAFF', 'DRIVER']),
          displayName: trimmed(AdminUsersCreateBody.shape.displayName),
          email: z.union([z.literal(''), z.email()]),
          phone: z.union([z.literal(''), z.string().regex(/^\d{8}$/)]),
          /** Décision n° 102 : mot de passe provisoire généré par le serveur, envoyé ou copié */
          credentialsDelivery: AdminUsersCreateBody.shape.credentialsDelivery,
          locale: z.enum(['fr', 'en', 'ar']),
          roleIds: AdminUsersCreateBody.shape.roleIds,
          scope: z.object({
            mode: z.enum(['GLOBAL', 'BRANCH']),
            branchIds: z.array(z.string()),
          }),
          /** Décision n° 55 : null tant que l'interrupteur n'a pas été touché (suit la proposition) */
          mfaEnabled: z.boolean().nullable(),
        })
        .superRefine((values, ctx) => {
          // Décision n° 50 : un compte a un e-mail ou un téléphone
          if (!values.email && !values.phone) {
            // Les deux champs en rouge : l'un ou l'autre suffit
            for (const path of ['email', 'phone'] as const) {
              ctx.addIssue({
                code: 'custom',
                path: [path],
                message: t('users.form.identifierRequired'),
              });
            }
          }
          // Décision n° 59 : le périmètre est imposé par les rôles choisis (contrôlé aussi par le serveur)
          const { kind } = scopeRuleOf(roles.data ?? [], values.roleIds);
          const scope = values.scope as ScopeValue;
          if (!kind || scopeMatchesKind(scope, kind)) {
            if (kind === 'GLOBAL' && !canGrantGlobal(me)) {
              ctx.addIssue({
                code: 'custom',
                path: ['scope'],
                message: t('scope.globalNotAllowed'),
              });
            }
            return;
          }
          const message =
            kind === 'SINGLE_BRANCH'
              ? t('scope.singleRequired')
              : kind === 'MULTI_BRANCH'
                ? t('scope.branchRequired')
                : t('scope.globalNotAllowed');
          ctx.addIssue({ code: 'custom', path: ['scope'], message });
        }),
    [t, roles.data, me],
  );
  type Values = z.infer<typeof schema>;

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    // Premier champ en erreur dans l'ordre de la page (`useFormErrorFocus`), groupes compris
    shouldFocusError: false,
    defaultValues: {
      audience: 'STAFF',
      displayName: '',
      email: '',
      phone: '',
      credentialsDelivery: 'EMAIL',
      // Langue non demandée à la création : français par défaut (décision n° 45), changée ensuite par la personne
      locale: 'fr',
      roleIds: [],
      scope: { mode: 'BRANCH', branchIds: [] },
      mfaEnabled: null,
    },
  });
  const { errors, isSubmitting, isDirty } = form.formState;
  const { formRef, focusFirstError } = useFormErrorFocus();
  // Fiche du compte créé : la navigation attend que le garde de saisie soit levé et, pour des
  // accès à copier, que la fenêtre du message soit fermée
  const [createdId, setCreatedId] = useState<string | null>(null);

  useEffect(() => {
    if (createdId && !shared) void navigate(`/admin/users/${createdId}`, { replace: true });
  }, [createdId, shared, navigate]);
  const audience = useWatch({ control: form.control, name: 'audience' });
  const roleIds = useWatch({ control: form.control, name: 'roleIds' });
  const audienceRoles = rolesForAudience(roles.data, audience);
  const scopeRule = scopeRuleOf(audienceRoles, roleIds);
  // Décision n° 55 : 2FA proposée si un des rôles choisis est sensible, jusqu'à un choix explicite
  const mfaProposed = audienceRoles.some((r) => roleIds.includes(r.id) && r.mfaRequired);
  const mfaChoice = useWatch({ control: form.control, name: 'mfaEnabled' });
  const mfaEnabled = mfaChoice ?? mfaProposed;
  const [email, phone, delivery] = useWatch({
    control: form.control,
    name: ['email', 'phone', 'credentialsDelivery'],
  });
  useIdentifierErrors(form, email, phone);
  const hasEmail = email.trim() !== '';
  const shownDelivery = effectiveDelivery(email, delivery);
  // Message écrit dans la langue du compte (décision n° 47), comme depuis le menu Actions (n° 61)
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

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      const user = await adminUsersCreate({
        audience: values.audience,
        displayName: values.displayName,
        ...(values.email && { email: values.email }),
        ...(values.phone && { phone: `+216${values.phone}` }),
        credentialsDelivery: effectiveDelivery(values.email, values.credentialsDelivery),
        locale: values.locale,
        roleIds: values.roleIds,
        scopes: toScopes(values.scope as ScopeValue),
        mfaEnabled: values.mfaEnabled ?? mfaProposed,
      });
      await invalidatePaths(queryClient, API_PATHS.users, API_PATHS.roles);
      if (user.password) {
        toast.success(t('users.created', { name: user.displayName }));
        setShared(shareOf(user, user.password));
      } else {
        toast.success(t('users.createdEmail', { name: user.displayName, email: user.email ?? '' }));
      }
      setCreatedId(user.id);
    } catch (caught) {
      // Chaque erreur sous son champ (e-mail ou téléphone pris : `errors[]` nomme le champ), puis on y va
      if (applyServerFieldErrors(t, caught, form.setError, FORM_FIELDS, { scopes: 'scope' })) {
        focusFirstError();
        return;
      }
      const field = CODE_TO_FIELD[problemCode(caught)];
      if (field) form.setError(field, { type: 'server', message: problemMessage(t, caught) });
      else setError(caught);
      focusFirstError();
    }
  }, focusFirstError);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <UnsavedChangesGuard when={isDirty && createdId === null} />
      <PageHeader
        title={t('users.createTitle')}
        documentTitle={t('users.createTitle')}
        description={t('users.createDescription')}
        breadcrumbs={[
          { label: t('nav:groups.access') },
          { label: t('users.title'), to: '/admin/users' },
          { label: t('users.createTitle') },
        ]}
      />
      <form ref={formRef} onSubmit={(event) => void submit(event)} noValidate className="space-y-6">
        {error !== null && <ProblemAlert error={error} />}

        <FormSection title={t('users.form.identity')} description={t('users.form.identityHelp')}>
          <FieldSet legend={t('users.form.audience')} required>
            <Controller
              control={form.control}
              name="audience"
              render={({ field }) => (
                <RadioCards
                  id={audienceId}
                  value={field.value}
                  onChange={(value) => {
                    field.onChange(value);
                    // Les rôles dépendent du type de compte (ROLE_AUDIENCE_MISMATCH), le périmètre des rôles
                    form.setValue('roleIds', []);
                    form.setValue('scope', { mode: 'BRANCH', branchIds: [] });
                  }}
                  options={AUDIENCES.map(({ value, icon }) => ({
                    value,
                    icon,
                    label: t(`audience.${value}`),
                    help: t(`users.form.audienceHelp.${value}`),
                  }))}
                />
              )}
            />
          </FieldSet>
          <Field label={t('users.form.displayName')} required error={errors.displayName?.message}>
            {(control) => (
              <Input
                {...control}
                {...form.register('displayName')}
                autoComplete="off"
                maxLength={120}
              />
            )}
          </Field>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field
              label={t('users.form.email')}
              error={errors.email?.message}
              help={t('users.form.emailHelp')}
            >
              {(control) => (
                <Input
                  {...control}
                  {...form.register('email')}
                  maxLength={254}
                  type="email"
                  autoComplete="off"
                  spellCheck={false}
                />
              )}
            </Field>
            <Field
              label={t('users.form.phone')}
              error={errors.phone?.message}
              help={t('users.form.phoneHelp')}
            >
              {(control) => <PhoneInput {...control} {...form.register('phone')} />}
            </Field>
          </div>
        </FormSection>

        <FormSection title={t('users.form.accessTitle')} description={t('users.form.rolesHelp')}>
          <Controller
            control={form.control}
            name="roleIds"
            render={({ field }) => (
              <RolePicker
                roles={audienceRoles}
                isLoading={roles.isPending}
                value={field.value}
                onChange={(ids) => {
                  field.onChange(ids);
                  // Décision n° 59 : le périmètre suit le type exigé, en gardant les agences choisies
                  const { kind } = scopeRuleOf(audienceRoles, ids);
                  form.setValue(
                    'scope',
                    fitScopeToKind(form.getValues('scope') as ScopeValue, kind),
                    {
                      shouldValidate: form.formState.isSubmitted,
                    },
                  );
                }}
                invalid={Boolean(errors.roleIds)}
              />
            )}
          />
          {errors.roleIds && (
            <p className="text-xs text-destructive" role="alert">
              {errors.roleIds.message}
            </p>
          )}
          <FormSubsection title={t('scope.title')} description={t('scope.description')}>
            <Controller
              control={form.control}
              name="scope"
              render={({ field }) => (
                <ScopeEditor
                  value={field.value as ScopeValue}
                  onChange={field.onChange}
                  kind={scopeRule.kind}
                  imposedBy={scopeRule.imposedBy}
                  mixed={scopeRule.mixed}
                  error={errors.scope?.message ?? errors.scope?.branchIds?.message}
                />
              )}
            />
          </FormSubsection>
        </FormSection>

        <FormSection title={t('users.form.security')} description={t('users.form.securityHelp')}>
          <Controller
            control={form.control}
            name="mfaEnabled"
            render={({ field }) => (
              <MfaSwitch
                checked={mfaEnabled}
                onCheckedChange={field.onChange}
                proposed={mfaProposed}
              />
            )}
          />
        </FormSection>

        <FormSection
          title={t('users.form.credentials')}
          description={t('users.form.credentialsHelp')}
        >
          <Controller
            control={form.control}
            name="credentialsDelivery"
            render={({ field }) => (
              <RadioCards
                id={deliveryId}
                value={shownDelivery}
                onChange={field.onChange}
                options={[
                  {
                    value: 'EMAIL',
                    icon: MailIcon,
                    label: t('users.form.delivery.EMAIL'),
                    help: hasEmail
                      ? t('users.form.deliveryHelp.EMAIL')
                      : t('users.form.deliveryHelp.EMAIL_MISSING'),
                    disabled: !hasEmail,
                  },
                  {
                    value: 'COPY',
                    icon: CopyIcon,
                    label: t('users.form.delivery.COPY'),
                    help: t('users.form.deliveryHelp.COPY'),
                  },
                ]}
              />
            )}
          />
        </FormSection>

        <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
          <Button asChild variant="outline">
            <Link to="/admin/users">{t('ui:actions.cancel')}</Link>
          </Button>
          <SubmitButton
            pending={isSubmitting}
            pendingLabel={t('users.form.creating')}
            icon={<UserPlusIcon aria-hidden />}
          >
            {t('users.form.create')}
          </SubmitButton>
        </div>
      </form>

      <CredentialsShareDialog shared={shared} onClose={() => setShared(null)} />
    </div>
  );
}
