import {
  getTeamListQueryKey,
  teamCreate,
  useSubAccountsList,
  useTeamRoles,
  type TeamMember,
} from '@droppex/api-client';
import { TeamCreateBody } from '@droppex/api-client/zod';
import { Button } from '@droppex/ui/components/button';
import { Input } from '@droppex/ui/components/input';
import { Skeleton } from '@droppex/ui/components/skeleton';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { CopyIcon, MailIcon, UserPlusIcon } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import { useMe } from '@/shared/auth/use-me';
import {
  CredentialsShareDialog,
  type SharedCredentials,
} from '@/shared/components/credentials-share-dialog';
import { Field, FieldSet } from '@/shared/components/field';
import { FormSection } from '@/shared/components/form-section';
import { PageHeader } from '@/shared/components/page-header';
import { PhoneInput } from '@/shared/components/phone-input';
import { RadioCards } from '@/shared/components/radio-cards';
import { ProblemAlert } from '@/shared/components/states';
import { SubmitButton } from '@/shared/components/submit-button';
import { applyServerFieldErrors, problemCode, problemMessage } from '@/shared/errors';
import { useFormErrorFocus } from '@/shared/forms/focus-first-error';
import { trimmed } from '@/shared/forms/trimmed';
import { Forbidden } from '@/shared/permissions/guards';
import { FEATURES, hasLevel } from '@/shared/permissions/permissions';
import { ProLockedPage } from '@/shared/components/pro-locked-page';
import { profileOptions, shareOf } from './team-common';
import { ShopsPicker } from './team-widgets';

/** Codes d'erreur du serveur qui concernent un champ précis */
const CODE_TO_FIELD: Record<string, 'email' | 'roleId' | 'subAccountIds'> = {
  CREDENTIALS_EMAIL_MISSING: 'email',
  TEAM_ROLE_NOT_ALLOWED: 'roleId',
  ROLE_NOT_FOUND: 'roleId',
  GRANT_EXCEEDS_OWN_RIGHTS: 'roleId',
  TEAM_ASSIGNMENT_NOT_ALLOWED: 'subAccountIds',
  SUB_ACCOUNT_NOT_FOUND: 'subAccountIds',
};
const FORM_FIELDS = ['displayName', 'email', 'phone', 'roleId', 'subAccountIds'] as const;

type Delivery = 'EMAIL' | 'COPY';

/** Sans e-mail, les accès ne peuvent être que copiés (décisions n° 98 et 102) */
function effectiveDelivery(email: string, delivery: Delivery): Delivery {
  return email.trim() ? delivery : 'COPY';
}

/** Entrée : le gérant Pro (`pro.team` Validation) ; Lite sans droit : page verrouillée ; sinon refus. */
export function MemberCreateRoute() {
  const { t } = useTranslation('nav');
  const me = useMe();
  if (hasLevel(me.permissions, FEATURES.team, 'APPROVE')) {
    // Décision n° 107 : compte repassé en Lite, gestion gelée (le serveur répondrait TEAM_REQUIRES_PRO)
    if (me.account?.offer !== 'PRO') return <Navigate to="/team" replace />;
    return <MemberCreatePage />;
  }
  if (me.account?.offer === 'LITE' && !hasLevel(me.permissions, FEATURES.team, 'READ')) {
    return <ProLockedPage title={t('team')} />;
  }
  return <Forbidden feature={FEATURES.team} level="APPROVE" />;
}

/**
 * Nouveau collaborateur du compte Pro (DS-04 §3, décision n° 106, `POST /team/users`) : un profil
 * livré (DS-04 §3.1), des boutiques pour un profil affectable (ligne 9 ; aucune = toutes), mot de
 * passe provisoire généré par le serveur, envoyé par e-mail ou copié (décisions n° 61, 70, 102).
 */
export function MemberCreatePage() {
  const { t, i18n } = useTranslation('portal');
  const { t: tNav } = useTranslation('nav');
  const { t: tAccess } = useTranslation('access');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const profileId = useId();
  const deliveryId = useId();
  const roles = useTeamRoles({ query: { staleTime: 60_000 } });
  const shops = useSubAccountsList({ query: { staleTime: 60_000 } });
  const [error, setError] = useState<unknown>(null);
  const [shared, setShared] = useState<SharedCredentials | null>(null);

  const schema = useMemo(
    () =>
      z
        .object({
          displayName: trimmed(TeamCreateBody.shape.displayName),
          email: z.union([z.literal(''), z.email()]),
          phone: z.union([z.literal(''), z.string().regex(/^\d{8}$/)]),
          credentialsDelivery: TeamCreateBody.shape.credentialsDelivery,
          roleId: z.string().min(1, t('team.form.profileRequired')),
          subAccountIds: z.array(z.string()),
        })
        .superRefine((values, ctx) => {
          // Un collaborateur a un e-mail ou un téléphone (décision n° 98) : les deux champs en rouge
          if (!values.email && !values.phone) {
            for (const path of ['email', 'phone'] as const) {
              ctx.addIssue({
                code: 'custom',
                path: [path],
                message: tAccess('users.form.identifierRequired'),
              });
            }
          }
        }),
    [t, tAccess],
  );
  type Values = z.infer<typeof schema>;

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    shouldFocusError: false,
    defaultValues: {
      displayName: '',
      email: '',
      phone: '',
      credentialsDelivery: 'EMAIL',
      roleId: '',
      subAccountIds: [],
    },
  });
  const { errors, isSubmitting } = form.formState;
  const { formRef, focusFirstError } = useFormErrorFocus();
  // Fiche du collaborateur créé : la navigation attend la fermeture de la fenêtre des accès copiés
  const [createdId, setCreatedId] = useState<string | null>(null);
  useEffect(() => {
    if (createdId && !shared) void navigate(`/team/${createdId}`, { replace: true });
  }, [createdId, shared, navigate]);

  const [email, delivery, roleId] = useWatch({
    control: form.control,
    name: ['email', 'credentialsDelivery', 'roleId'],
  });
  const hasEmail = email.trim() !== '';
  const shownDelivery = effectiveDelivery(email, delivery);
  const role = roles.data?.find((candidate) => candidate.id === roleId);
  const assignable = role?.assignable ?? false;

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      const created = await teamCreate({
        displayName: values.displayName,
        ...(values.email && { email: values.email }),
        ...(values.phone && { phone: `+216${values.phone}` }),
        credentialsDelivery: effectiveDelivery(values.email, values.credentialsDelivery),
        roleId: values.roleId,
        // DS-04 §3.1 ligne 9 : affectation seulement pour un profil affectable
        subAccountIds: assignable ? values.subAccountIds : [],
      });
      await queryClient.invalidateQueries({ queryKey: getTeamListQueryKey() });
      const { password, ...member } = created;
      if (password) {
        toast.success(t('team.create.created', { name: member.displayName }));
        setShared(shareOf(i18n, member as TeamMember, password));
      } else {
        toast.success(t('team.create.createdEmail', { email: member.email ?? '' }));
      }
      setCreatedId(member.id);
    } catch (caught) {
      if (applyServerFieldErrors(t, caught, form.setError, FORM_FIELDS)) {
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
      <PageHeader
        title={t('team.create.title')}
        documentTitle={t('team.create.title')}
        description={t('team.create.description')}
        breadcrumbs={[{ label: tNav('team'), to: '/team' }, { label: t('team.create.title') }]}
      />
      <form ref={formRef} onSubmit={(event) => void submit(event)} noValidate className="space-y-6">
        {error !== null && <ProblemAlert error={error} />}

        <FormSection title={t('team.form.identity')} description={t('team.form.identityHelp')}>
          <Field label={t('team.form.displayName')} required error={errors.displayName?.message}>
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
              label={t('team.form.email')}
              error={errors.email?.message}
              help={t('team.form.emailHelp')}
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
              label={t('team.form.phone')}
              error={errors.phone?.message}
              help={t('team.form.phoneHelp')}
            >
              {(control) => <PhoneInput {...control} {...form.register('phone')} />}
            </Field>
          </div>
        </FormSection>

        <FormSection title={t('team.form.profile')} description={t('team.form.profileHelp')}>
          {roles.isPending ? (
            <div className="grid gap-2 sm:grid-cols-2" aria-busy>
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-16 rounded-xl" />
              ))}
            </div>
          ) : roles.error ? (
            <ProblemAlert error={roles.error} />
          ) : (
            <FieldSet legend={t('team.form.profileLegend')} required error={errors.roleId?.message}>
              <Controller
                control={form.control}
                name="roleId"
                render={({ field }) => (
                  <RadioCards
                    id={profileId}
                    value={field.value}
                    onChange={(value) => {
                      field.onChange(value);
                      form.clearErrors('subAccountIds');
                    }}
                    options={profileOptions(roles.data, t)}
                  />
                )}
              />
            </FieldSet>
          )}
          {role && (
            <FieldSet
              legend={t('team.form.shops')}
              help={assignable ? t('team.form.shopsHelp') : t('team.form.shopsAll')}
              error={errors.subAccountIds?.message}
            >
              {assignable && (
                <Controller
                  control={form.control}
                  name="subAccountIds"
                  render={({ field }) => (
                    <ShopsPicker
                      shops={shops.data}
                      isPending={shops.isPending}
                      value={field.value}
                      onChange={field.onChange}
                    />
                  )}
                />
              )}
            </FieldSet>
          )}
        </FormSection>

        <FormSection
          title={t('team.form.credentials')}
          description={t('team.form.credentialsHelp')}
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
                    label: t('team.form.delivery.EMAIL'),
                    help: hasEmail
                      ? t('team.form.deliveryHelp.EMAIL')
                      : t('team.form.deliveryHelp.EMAIL_MISSING'),
                    disabled: !hasEmail,
                  },
                  {
                    value: 'COPY',
                    icon: CopyIcon,
                    label: t('team.form.delivery.COPY'),
                    help: t('team.form.deliveryHelp.COPY'),
                  },
                ]}
              />
            )}
          />
        </FormSection>

        <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
          <Button asChild variant="outline">
            <Link to="/team">{t('ui:actions.cancel')}</Link>
          </Button>
          <SubmitButton
            pending={isSubmitting}
            pendingLabel={t('team.create.creating')}
            icon={<UserPlusIcon aria-hidden />}
          >
            {t('team.create.submit')}
          </SubmitButton>
        </div>
      </form>

      <CredentialsShareDialog shared={shared} onClose={() => setShared(null)} />
    </div>
  );
}
