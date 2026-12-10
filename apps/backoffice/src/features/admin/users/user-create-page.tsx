import { adminUsersCreate, useAdminRolesList, type Audience } from '@droppex/api-client';
import { AdminUsersCreateBody } from '@droppex/api-client/zod';
import { Button } from '@droppex/ui/components/button';
import { Input } from '@droppex/ui/components/input';
import { RadioGroup, RadioGroupItem } from '@droppex/ui/components/radio-group';
import { cn } from '@droppex/ui/lib/utils';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { TruckIcon, UserPlusIcon, UserRoundIcon } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import { API_PATHS, invalidatePaths } from '@/shared/api/invalidate';
import { Field, FieldSet } from '@/shared/components/field';
import { FormSection, FormSubsection } from '@/shared/components/form-section';
import { PageHeader } from '@/shared/components/page-header';
import { PasswordInput } from '@/shared/components/password-input';
import { ProblemAlert } from '@/shared/components/states';
import { SubmitButton } from '@/shared/components/submit-button';
import { UnsavedChangesGuard } from '@/shared/components/unsaved-changes';
import { applyServerFieldErrors, problemCode, problemMessage } from '@/shared/errors';
import { useMe } from '@/shared/auth/use-me';
import { passwordHints, passwordReasons } from '@/shared/forms/password-hints';
import { fitScopeToKind, scopeMatchesKind } from '@/shared/scope-kind';
import {
  canGrantGlobal,
  rolesForAudience,
  scopeRuleOf,
  toScopes,
  type ScopeValue,
} from './access-rules';
import { MfaSwitch } from './mfa-switch';
import { PhoneInput } from './phone-input';
import { RolePicker } from './role-picker';
import { isWeakPasswordRefusal, usePasswordPolicy } from './weak-password';
import { WeakPasswordCard } from './weak-password-option';
import { ScopeEditor } from './scope-editor';

const AUDIENCES: { value: Audience; icon: typeof UserRoundIcon }[] = [
  { value: 'STAFF', icon: UserRoundIcon },
  { value: 'DRIVER', icon: TruckIcon },
];

/** Codes d'erreur du serveur qui concernent un champ précis */
const CODE_TO_FIELD: Record<string, 'email' | 'roleIds' | 'scope'> = {
  USER_IDENTIFIER_TAKEN: 'email',
  USER_IDENTIFIER_REQUIRED: 'email',
  MFA_EMAIL_REQUIRED: 'email',
  GRANT_EXCEEDS_OWN_RIGHTS: 'roleIds',
  ROLE_AUDIENCE_MISMATCH: 'roleIds',
  ROLE_NOT_FOUND: 'roleIds',
  SCOPE_EXCEEDS_OWN_SCOPE: 'scope',
  BRANCH_NOT_FOUND: 'scope',
  DRIVER_SCOPE_SINGLE_BRANCH: 'scope',
  SCOPE_NOT_ALLOWED_BY_ROLES: 'scope',
};
const FORM_FIELDS = ['displayName', 'email', 'phone', 'password', 'roleIds', 'scope'] as const;

/** Création d'un compte du personnel ou d'un livreur (décision n° 50, `POST /admin/users`). */
export function UserCreatePage() {
  const { t } = useTranslation('access');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const audienceId = useId();
  const me = useMe();
  const roles = useAdminRolesList({ query: { staleTime: 60_000 } });
  const policy = usePasswordPolicy();
  const [error, setError] = useState<unknown>(null);

  const schema = useMemo(
    () =>
      z
        .object({
          audience: z.enum(['STAFF', 'DRIVER']),
          displayName: AdminUsersCreateBody.shape.displayName,
          email: z.union([z.literal(''), z.email()]),
          phone: z.union([z.literal(''), z.string().regex(/^\d{8}$/)]),
          password: AdminUsersCreateBody.shape.password,
          /** Décision n° 60 : mots de passe faibles autorisés sur le compte */
          weakPasswordAllowed: z.boolean(),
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
            ctx.addIssue({
              code: 'custom',
              path: ['email'],
              message: t('users.form.identifierRequired'),
            });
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
    defaultValues: {
      audience: 'STAFF',
      displayName: '',
      email: '',
      phone: '',
      password: '',
      weakPasswordAllowed: false,
      // Langue non demandée à la création : français par défaut (décision n° 45), changée ensuite par la personne
      locale: 'fr',
      roleIds: [],
      scope: { mode: 'BRANCH', branchIds: [] },
      mfaEnabled: null,
    },
  });
  const { errors, isSubmitting, isDirty } = form.formState;
  // Fiche du compte créé : la navigation attend que le garde de saisie soit levé
  const [createdId, setCreatedId] = useState<string | null>(null);
  // Décision n° 60 : refus du serveur porté par la carte « mot de passe faible » (un seul message)
  const [weakRefused, setWeakRefused] = useState(false);

  useEffect(() => {
    if (createdId) void navigate(`/admin/users/${createdId}`, { replace: true });
  }, [createdId, navigate]);
  const audience = useWatch({ control: form.control, name: 'audience' });
  const roleIds = useWatch({ control: form.control, name: 'roleIds' });
  const audienceRoles = rolesForAudience(roles.data, audience);
  const scopeRule = scopeRuleOf(audienceRoles, roleIds);
  // Décision n° 55 : 2FA proposée si un des rôles choisis est sensible, jusqu'à un choix explicite
  const mfaProposed = audienceRoles.some((r) => roleIds.includes(r.id) && r.mfaRequired);
  const mfaChoice = useWatch({ control: form.control, name: 'mfaEnabled' });
  const mfaEnabled = mfaChoice ?? mfaProposed;
  const weakPasswordAllowed = useWatch({ control: form.control, name: 'weakPasswordAllowed' });
  const passwordMin = weakPasswordAllowed ? policy?.weakMinLength : policy?.minLength;
  const [password, email, phone] = useWatch({
    control: form.control,
    name: ['password', 'email', 'phone'],
  });
  // Décision n° 60 : un mot de passe faible tapé fait apparaître l'avertissement et la case, en ligne
  const hints = policy
    ? passwordHints(password, { recommendedLength: policy.minLength, identifiers: [email, phone] })
    : [];
  const showWeakOption = policy !== undefined && (hints.length > 0 || weakPasswordAllowed);

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      const user = await adminUsersCreate({
        audience: values.audience,
        displayName: values.displayName,
        ...(values.email && { email: values.email }),
        ...(values.phone && { phone: `+216${values.phone}` }),
        password: values.password,
        weakPasswordAllowed: values.weakPasswordAllowed,
        locale: values.locale,
        roleIds: values.roleIds,
        scopes: toScopes(values.scope as ScopeValue),
        mfaEnabled: values.mfaEnabled ?? mfaProposed,
      });
      await invalidatePaths(queryClient, API_PATHS.users, API_PATHS.roles);
      toast.success(t('users.created', { name: user.displayName }));
      if (user.passwordWarnings.length > 0 && policy) {
        toast.warning(
          t('ui:weakPassword.accepted', {
            reasons: passwordReasons(t, user.passwordWarnings, policy.minLength),
          }),
        );
      }
      setCreatedId(user.id);
    } catch (caught) {
      const field = CODE_TO_FIELD[problemCode(caught)];
      if (field) {
        form.setError(field, { type: 'server', message: problemMessage(t, caught) });
        form.setFocus(field === 'scope' ? 'scope.mode' : field);
        return;
      }
      if (!applyServerFieldErrors(t, caught, form.setError, FORM_FIELDS, { scopes: 'scope' })) {
        setError(caught);
        return;
      }
      // Décision n° 60 : mot de passe faible refusé ? La carte porte le seul message et propose la case
      if (isWeakPasswordRefusal(caught) && !values.weakPasswordAllowed && policy) {
        if (showWeakOption) {
          form.clearErrors('password');
          setWeakRefused(true);
        } else {
          form.setError('password', {
            type: 'server',
            message: t('users.form.passwordTooShort', { min: policy.minLength }),
          });
        }
      }
    }
  });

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
      <form onSubmit={(event) => void submit(event)} noValidate className="space-y-6">
        {error !== null && <ProblemAlert error={error} />}

        <FormSection title={t('users.form.identity')} description={t('users.form.identityHelp')}>
          <FieldSet legend={t('users.form.audience')} required>
            <Controller
              control={form.control}
              name="audience"
              render={({ field }) => (
                <RadioGroup
                  value={field.value}
                  onValueChange={(value) => {
                    field.onChange(value);
                    // Les rôles dépendent du type de compte (ROLE_AUDIENCE_MISMATCH), le périmètre des rôles
                    form.setValue('roleIds', []);
                    form.setValue('scope', { mode: 'BRANCH', branchIds: [] });
                  }}
                  className="grid gap-2 sm:grid-cols-2"
                >
                  {AUDIENCES.map(({ value, icon: Icon }) => (
                    <label
                      key={value}
                      htmlFor={`${audienceId}-${value}`}
                      className={cn(
                        'flex cursor-pointer items-start gap-3 rounded-xl border bg-card p-3 transition-colors duration-150 hover:bg-muted/50',
                        field.value === value && 'border-primary ring-2 ring-primary/20',
                      )}
                    >
                      <RadioGroupItem
                        id={`${audienceId}-${value}`}
                        value={value}
                        className="mt-0.5"
                      />
                      <span className="space-y-0.5">
                        <span className="flex items-center gap-1.5 text-sm font-medium">
                          <Icon className="size-4 text-muted-foreground" aria-hidden />
                          {t(`audience.${value}`)}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {t(`users.form.audienceHelp.${value}`)}
                        </span>
                      </span>
                    </label>
                  ))}
                </RadioGroup>
              )}
            />
          </FieldSet>
          <Field label={t('users.form.displayName')} required error={errors.displayName?.message}>
            {(control) => (
              <Input {...control} {...form.register('displayName')} autoComplete="off" />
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

        <FormSection title={t('users.form.signIn')} description={t('users.form.signInHelp')}>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Field
                label={t('users.form.password')}
                required
                error={errors.password?.message}
                help={
                  passwordMin === undefined
                    ? t('users.form.passwordHelp')
                    : `${t('users.form.passwordHelp')} ${t('users.form.passwordMin', { min: passwordMin })}`
                }
              >
                {(control) => (
                  <PasswordInput
                    {...control}
                    {...form.register('password', { onChange: () => setWeakRefused(false) })}
                    autoComplete="new-password"
                    onGenerate={(generated) => {
                      setWeakRefused(false);
                      form.setValue('password', generated, {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                    }}
                  />
                )}
              </Field>
              {policy && showWeakOption && (
                <Controller
                  control={form.control}
                  name="weakPasswordAllowed"
                  render={({ field }) => (
                    <WeakPasswordCard
                      hints={hints}
                      recommendedLength={policy.minLength}
                      checked={field.value}
                      refused={weakRefused}
                      onCheckedChange={(checked) => {
                        field.onChange(checked);
                        setWeakRefused(false);
                        // L'erreur « trop court » ne vaut plus si la règle change
                        if (errors.password?.type === 'server') form.clearErrors('password');
                      }}
                    />
                  )}
                />
              )}
            </div>
          </div>
          <div className="border-t pt-4">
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
          </div>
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
    </div>
  );
}
