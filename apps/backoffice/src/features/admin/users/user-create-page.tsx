import { adminUsersCreate, useAdminRolesList, type Audience } from '@droppex/api-client';
import { AdminUsersCreateBody } from '@droppex/api-client/zod';
import { APP_LANGUAGES, type Language } from '@droppex/i18n';
import { Button } from '@droppex/ui/components/button';
import { Input } from '@droppex/ui/components/input';
import { RadioGroup, RadioGroupItem } from '@droppex/ui/components/radio-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@droppex/ui/components/select';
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
import { rolesForAudience, toScopes, type ScopeValue } from './access-rules';
import { MfaSwitch } from './mfa-switch';
import { PhoneInput } from './phone-input';
import { RolePicker } from './role-picker';
import { ScopeEditor } from './scope-editor';

const AUDIENCES: { value: Audience; icon: typeof UserRoundIcon }[] = [
  { value: 'STAFF', icon: UserRoundIcon },
  { value: 'DRIVER', icon: TruckIcon },
];

/** Langues proposées pour le compte : celles de son application (décision n° 45) */
const LANGUAGES_OF: Record<Audience, readonly Language[]> = {
  STAFF: APP_LANGUAGES.backoffice,
  DRIVER: APP_LANGUAGES.driver,
  MERCHANT: APP_LANGUAGES.portal,
  OFFICE: APP_LANGUAGES.portal,
};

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
};
const FORM_FIELDS = ['displayName', 'email', 'phone', 'password', 'roleIds', 'scope'] as const;

/** Création d'un compte du personnel ou d'un livreur (décision n° 50, `POST /admin/users`). */
export function UserCreatePage() {
  const { t } = useTranslation('access');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const audienceId = useId();
  const roles = useAdminRolesList({ query: { staleTime: 60_000 } });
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
          locale: z.enum(['fr', 'en', 'ar']),
          roleIds: AdminUsersCreateBody.shape.roleIds,
          scope: z.object({
            mode: z.enum(['GLOBAL', 'BRANCH', 'SELF']),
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
          if (values.scope.mode === 'BRANCH' && values.scope.branchIds.length === 0) {
            ctx.addIssue({ code: 'custom', path: ['scope'], message: t('scope.branchRequired') });
          }
        }),
    [t],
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
      locale: 'fr',
      roleIds: [],
      scope: { mode: 'BRANCH', branchIds: [] },
      mfaEnabled: null,
    },
  });
  const { errors, isSubmitting, isDirty } = form.formState;
  // Fiche du compte créé : la navigation attend que le garde de saisie soit levé
  const [createdId, setCreatedId] = useState<string | null>(null);

  useEffect(() => {
    if (createdId) void navigate(`/admin/users/${createdId}`, { replace: true });
  }, [createdId, navigate]);
  const audience = useWatch({ control: form.control, name: 'audience' });
  const roleIds = useWatch({ control: form.control, name: 'roleIds' });
  const audienceRoles = rolesForAudience(roles.data, audience);
  // Décision n° 55 : 2FA proposée si un des rôles choisis est sensible, jusqu'à un choix explicite
  const mfaProposed = audienceRoles.some((r) => roleIds.includes(r.id) && r.mfaRequired);
  const mfaChoice = useWatch({ control: form.control, name: 'mfaEnabled' });
  const mfaEnabled = mfaChoice ?? mfaProposed;

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      const user = await adminUsersCreate({
        audience: values.audience,
        displayName: values.displayName,
        ...(values.email && { email: values.email }),
        ...(values.phone && { phone: `+216${values.phone}` }),
        password: values.password,
        locale: values.locale,
        roleIds: values.roleIds,
        scopes: toScopes(values.scope as ScopeValue),
        mfaEnabled: values.mfaEnabled ?? mfaProposed,
      });
      await invalidatePaths(queryClient, API_PATHS.users, API_PATHS.roles);
      toast.success(t('users.created', { name: user.displayName }));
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
                    // Les rôles dépendent du type de compte (ROLE_AUDIENCE_MISMATCH)
                    form.setValue('roleIds', []);
                    if (value === 'STAFF' && form.getValues('scope.mode') === 'SELF') {
                      form.setValue('scope', { mode: 'BRANCH', branchIds: [] });
                    }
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
          <FormSubsection title={t('scope.title')} description={t('scope.description')}>
            <Controller
              control={form.control}
              name="scope"
              render={({ field }) => (
                <ScopeEditor
                  value={field.value as ScopeValue}
                  onChange={field.onChange}
                  audience={audience}
                  error={errors.scope?.message ?? errors.scope?.branchIds?.message}
                />
              )}
            />
          </FormSubsection>
        </FormSection>

        <FormSection title={t('users.form.roles')} description={t('users.form.rolesHelp')}>
          <Controller
            control={form.control}
            name="roleIds"
            render={({ field }) => (
              <RolePicker
                roles={audienceRoles}
                isLoading={roles.isPending}
                value={field.value}
                onChange={field.onChange}
                invalid={Boolean(errors.roleIds)}
              />
            )}
          />
          {errors.roleIds && (
            <p className="text-xs text-destructive" role="alert">
              {errors.roleIds.message}
            </p>
          )}
        </FormSection>

        <FormSection title={t('users.form.signIn')} description={t('users.form.signInHelp')}>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field
              label={t('users.form.password')}
              required
              error={errors.password?.message}
              help={t('users.form.passwordHelp')}
            >
              {(control) => (
                <PasswordInput
                  {...control}
                  {...form.register('password')}
                  autoComplete="new-password"
                />
              )}
            </Field>
            <Field label={t('users.form.locale')} required>
              {(control) => (
                <Controller
                  control={form.control}
                  name="locale"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id={control.id} className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {LANGUAGES_OF[audience].map((language) => (
                          <SelectItem key={language} value={language} lang={language}>
                            {t(`common:languages.${language}`)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              )}
            </Field>
          </div>
          <FormSubsection title={t('mfa.title')} description={t('mfa.description')}>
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
          </FormSubsection>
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
