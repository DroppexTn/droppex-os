import {
  getTeamGetQueryKey,
  getTeamListQueryKey,
  teamDelete,
  teamDisable,
  teamEnable,
  teamIssueCredentials,
  teamSetAccess,
  teamUpdate,
  useSubAccountsList,
  useTeamGet,
  useTeamRoles,
  type TeamMember,
} from '@droppex/api-client';
import { TeamUpdateBody } from '@droppex/api-client/zod';
import { APP_LANGUAGES, formatDateTime, type Language } from '@droppex/i18n';
import { Button } from '@droppex/ui/components/button';
import { Input } from '@droppex/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@droppex/ui/components/select';
import { Skeleton } from '@droppex/ui/components/skeleton';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import {
  CircleCheckIcon,
  CircleSlashIcon,
  CopyIcon,
  KeyRoundIcon,
  MailIcon,
  SaveIcon,
  Trash2Icon,
  TriangleAlertIcon,
} from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import { useMe } from '@/shared/auth/use-me';
import { ActionsMenu } from '@/shared/components/actions-menu';
import { ConfirmDialog } from '@/shared/components/confirm-dialog';
import {
  CredentialsShareDialog,
  type SharedCredentials,
} from '@/shared/components/credentials-share-dialog';
import { Field, FieldSet } from '@/shared/components/field';
import { FormSection } from '@/shared/components/form-section';
import { PageHeader } from '@/shared/components/page-header';
import { PhoneInput } from '@/shared/components/phone-input';
import { RadioCards } from '@/shared/components/radio-cards';
import { DetailSkeleton, ErrorState, ProblemAlert } from '@/shared/components/states';
import { SubmitButton } from '@/shared/components/submit-button';
import { applyServerFieldErrors, problemCode, problemMessage } from '@/shared/errors';
import { useFormErrorFocus } from '@/shared/forms/focus-first-error';
import { trimmed } from '@/shared/forms/trimmed';
import { APP_NAME } from '@/shared/i18n';
import { Forbidden } from '@/shared/permissions/guards';
import { FEATURES, hasLevel } from '@/shared/permissions/permissions';
import { useCan } from '@/shared/permissions/use-can';
import { ProLockedPage } from '@/shared/components/pro-locked-page';
import { profileOptions, shareOf, storeMember } from './team-common';
import { MemberStatusPill, ProfilePill, ShopsPicker } from './team-widgets';

/** Entrée : qui détient `pro.team` (lecture au moins) ; Lite sans droit : page verrouillée ; sinon refus. */
export function MemberRoute() {
  const { t } = useTranslation('nav');
  const me = useMe();
  const { id = '' } = useParams();
  if (hasLevel(me.permissions, FEATURES.team, 'READ')) return <MemberPage id={id} />;
  if (me.account?.offer === 'LITE') return <ProLockedPage title={t('team')} />;
  return <Forbidden feature={FEATURES.team} level="READ" />;
}

/**
 * Fiche d'un membre de l'équipe (DS-04 §3, décision n° 106) : identité (`PATCH /team/users/{id}`),
 * accès (profil et boutiques, `PUT /team/users/{id}/access`) et menu d'actions (accès, statut,
 * suppression). Le propriétaire se lit seulement (décision n° 70 : ses données sont celles du
 * compte, gérées par Droppex). Compte repassé en Lite : lecture seule (décision n° 107).
 */
export function MemberPage({ id }: { id: string }) {
  const { t } = useTranslation('portal');
  const { t: tNav } = useTranslation('nav');
  const me = useMe();
  const member = useTeamGet(id);
  const frozen = me.account?.offer !== 'PRO';
  const canManage = useCan(FEATURES.team, 'APPROVE') && !frozen;

  if (member.isPending) return <DetailSkeleton />;
  if (member.error) {
    return (
      <ErrorState error={member.error} onRetry={() => void member.refetch()} className="mt-6" />
    );
  }
  const data = member.data;
  const editable = canManage && !data.owner;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        title={data.displayName}
        documentTitle={data.displayName}
        description={
          data.owner
            ? t('team.ownerHelp')
            : frozen
              ? t('team.frozen.description')
              : t('team.member.description')
        }
        badges={
          <>
            <ProfilePill member={data} />
            <MemberStatusPill status={data.status} />
          </>
        }
        breadcrumbs={[{ label: tNav('team'), to: '/team' }, { label: data.displayName }]}
        inlineActions
        actions={editable && <MemberActionsMenu member={data} />}
      />
      <ProfileForm member={data} readOnly={!editable} />
      {!data.owner && <AccessForm member={data} readOnly={!editable} />}
    </div>
  );
}

function ProfileForm({ member, readOnly }: { member: TeamMember; readOnly: boolean }) {
  const { t } = useTranslation('portal');
  const { t: tAccess } = useTranslation('access');
  const queryClient = useQueryClient();
  const [error, setError] = useState<unknown>(null);

  const schema = useMemo(
    () =>
      z
        .object({
          displayName: trimmed(TeamUpdateBody.shape.displayName.unwrap()),
          email: z.union([z.literal(''), z.email()]),
          phone: z.union([z.literal(''), z.string().regex(/^\d{8}$/)]),
          locale: z.enum(['fr', 'en', 'ar']),
        })
        .superRefine((values, ctx) => {
          if (values.email || values.phone) return;
          for (const path of ['email', 'phone'] as const) {
            ctx.addIssue({
              code: 'custom',
              path: [path],
              message: tAccess('users.form.identifierRequired'),
            });
          }
        }),
    [tAccess],
  );
  type Values = z.infer<typeof schema>;
  const defaults = (source: TeamMember): Values => ({
    displayName: source.displayName,
    email: source.email ?? '',
    phone: source.phone?.replace(/^\+216/, '') ?? '',
    locale: source.locale,
  });
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    shouldFocusError: false,
    defaultValues: defaults(member),
  });
  const { errors, isSubmitting, isDirty, dirtyFields } = form.formState;
  const { formRef, focusFirstError } = useFormErrorFocus();

  // Nouvelle version reçue (autre onglet, temps réel) : formulaire remis à jour s'il est intact
  useEffect(() => {
    if (!form.formState.isDirty) form.reset(defaults(member));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [member]);

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      const updated = await teamUpdate(member.id, {
        version: member.version,
        ...(dirtyFields.displayName && { displayName: values.displayName }),
        ...(dirtyFields.email && { email: values.email || null }),
        ...(dirtyFields.phone && { phone: values.phone ? `+216${values.phone}` : null }),
        ...(dirtyFields.locale && { locale: values.locale }),
      });
      storeMember(queryClient, updated);
      form.reset(defaults(updated));
      toast.success(t('team.member.profileSaved'));
    } catch (caught) {
      if (!applyServerFieldErrors(t, caught, form.setError, ['displayName', 'email', 'phone'])) {
        setError(caught);
      }
      focusFirstError();
    }
  }, focusFirstError);

  return (
    <form ref={formRef} onSubmit={(event) => void submit(event)} noValidate>
      <FormSection
        title={t('team.form.identity')}
        description={readOnly ? undefined : t('team.form.identityHelp')}
      >
        {error !== null && (
          <ProblemAlert
            error={error}
            onReload={() => {
              setError(null);
              form.reset(defaults(member));
              void queryClient.invalidateQueries({ queryKey: getTeamGetQueryKey(member.id) });
            }}
          />
        )}
        <fieldset disabled={readOnly} className="space-y-4">
          <Field label={t('team.form.displayName')} required error={errors.displayName?.message}>
            {(control) => <Input {...control} {...form.register('displayName')} maxLength={120} />}
          </Field>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field
              label={t('team.form.email')}
              error={errors.email?.message}
              help={readOnly ? undefined : t('team.form.emailHelp')}
            >
              {(control) => (
                <Input
                  {...control}
                  {...form.register('email')}
                  type="email"
                  spellCheck={false}
                  maxLength={254}
                />
              )}
            </Field>
            <Field
              label={t('team.form.phone')}
              error={errors.phone?.message}
              help={readOnly ? undefined : t('team.form.phoneHelp')}
            >
              {(control) => <PhoneInput {...control} {...form.register('phone')} />}
            </Field>
          </div>
          <Field label={t('team.form.language')}>
            {(control) => (
              <Controller
                control={form.control}
                name="locale"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange} disabled={readOnly}>
                    <SelectTrigger id={control.id} className="w-full sm:w-64">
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
                )}
              />
            )}
          </Field>
        </fieldset>
        {!readOnly && (
          <div className="flex justify-end border-t pt-4">
            <SubmitButton
              className="w-full sm:w-auto"
              pending={isSubmitting}
              pendingLabel={t('ui:actions.saving')}
              disabled={!isDirty}
              icon={<SaveIcon aria-hidden />}
            >
              {t('ui:actions.save')}
            </SubmitButton>
          </div>
        )}
      </FormSection>
    </form>
  );
}

const ACCESS_CODE_TO_FIELD: Record<string, 'roleId' | 'subAccountIds'> = {
  TEAM_ROLE_NOT_ALLOWED: 'roleId',
  ROLE_NOT_FOUND: 'roleId',
  GRANT_EXCEEDS_OWN_RIGHTS: 'roleId',
  TEAM_ASSIGNMENT_NOT_ALLOWED: 'subAccountIds',
  SUB_ACCOUNT_NOT_FOUND: 'subAccountIds',
};

/** Profil et boutiques affectées (DS-04 §3.1) ; changer coupe les sessions du collaborateur. */
function AccessForm({ member, readOnly }: { member: TeamMember; readOnly: boolean }) {
  const { t } = useTranslation('portal');
  const queryClient = useQueryClient();
  const profileId = useId();
  const roles = useTeamRoles({ query: { staleTime: 60_000 } });
  const shops = useSubAccountsList({ query: { staleTime: 60_000 } });
  const [error, setError] = useState<unknown>(null);

  const schema = useMemo(
    () =>
      z.object({
        roleId: z.string().min(1, t('team.form.profileRequired')),
        subAccountIds: z.array(z.string()),
      }),
    [t],
  );
  type Values = z.infer<typeof schema>;
  const defaults = (source: TeamMember): Values => ({
    roleId: source.role?.id ?? '',
    subAccountIds: source.subAccountIds,
  });
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    shouldFocusError: false,
    defaultValues: defaults(member),
  });
  const { errors, isSubmitting, isDirty } = form.formState;
  const { formRef, focusFirstError } = useFormErrorFocus();
  useEffect(() => {
    if (!form.formState.isDirty) form.reset(defaults(member));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [member]);
  const roleId = useWatch({ control: form.control, name: 'roleId' });
  const role = roles.data?.find((candidate) => candidate.id === roleId);
  const assignable = role?.assignable ?? false;

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      const updated = await teamSetAccess(member.id, {
        version: member.version,
        roleId: values.roleId,
        subAccountIds: assignable ? values.subAccountIds : [],
      });
      storeMember(queryClient, updated);
      form.reset(defaults(updated));
      toast.success(t('team.member.accessSaved'));
    } catch (caught) {
      if (!applyServerFieldErrors(t, caught, form.setError, ['roleId', 'subAccountIds'])) {
        const field = ACCESS_CODE_TO_FIELD[problemCode(caught)];
        if (field) form.setError(field, { type: 'server', message: problemMessage(t, caught) });
        else setError(caught);
      }
      focusFirstError();
    }
  }, focusFirstError);

  return (
    <form ref={formRef} onSubmit={(event) => void submit(event)} noValidate>
      <FormSection
        title={t('team.member.accessTitle')}
        description={readOnly ? undefined : t('team.member.accessHelp')}
      >
        {error !== null && (
          <ProblemAlert
            error={error}
            onReload={() => {
              setError(null);
              form.reset(defaults(member));
              void queryClient.invalidateQueries({ queryKey: getTeamGetQueryKey(member.id) });
            }}
          />
        )}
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
                  disabled={readOnly}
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
                    disabled={readOnly}
                  />
                )}
              />
            )}
          </FieldSet>
        )}
        {!readOnly && (
          <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex gap-2 text-xs text-muted-foreground">
              <TriangleAlertIcon className="size-4 shrink-0 text-warning" aria-hidden />
              {t('team.member.accessNote')}
            </p>
            <SubmitButton
              className="w-full sm:w-auto"
              pending={isSubmitting}
              pendingLabel={t('ui:actions.saving')}
              disabled={!isDirty}
              icon={<SaveIcon aria-hidden />}
            >
              {t('ui:actions.save')}
            </SubmitButton>
          </div>
        )}
      </FormSection>
    </form>
  );
}

type Pending = 'email' | 'copy' | 'status' | 'delete' | null;

/**
 * Menu « Actions » du collaborateur (décision n° 61) : nouveaux accès par e-mail ou à copier,
 * désactivation ou réactivation, suppression douce.
 */
function MemberActionsMenu({ member }: { member: TeamMember }) {
  const { t, i18n } = useTranslation('portal');
  const { t: tAccess } = useTranslation('access');
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [pending, setPending] = useState<Pending>(null);
  const [shared, setShared] = useState<SharedCredentials | null>(null);
  const active = member.status === 'ACTIVE';
  const close = () => setPending(null);
  const reload = () =>
    void queryClient.invalidateQueries({ queryKey: getTeamGetQueryKey(member.id) });
  const lastLogin = member.lastLoginAt
    ? formatDateTime(new Date(member.lastLoginAt), i18n.language as Language)
    : null;

  return (
    <>
      <ActionsMenu
        label={t('team.member.actions.menuLabel', { name: member.displayName })}
        name={
          lastLogin
            ? `${member.displayName} · ${t('team.lastLogin', { date: lastLogin })}`
            : member.displayName
        }
        groups={[
          [
            {
              key: 'email',
              icon: MailIcon,
              label: tAccess('users.actions.sendEmail'),
              hint: member.email ? member.email : tAccess('users.actions.noEmail'),
              disabled: !member.email,
              onSelect: () => setPending('email'),
            },
            {
              key: 'copy',
              icon: CopyIcon,
              label: tAccess('users.actions.copy'),
              hint: tAccess('users.actions.copyHint'),
              onSelect: () => setPending('copy'),
            },
          ],
          [
            {
              key: 'status',
              icon: active ? CircleSlashIcon : CircleCheckIcon,
              label: active ? tAccess('users.actions.disable') : tAccess('users.actions.enable'),
              hint: active
                ? tAccess('users.actions.disableHint')
                : tAccess('users.actions.enableHint'),
              onSelect: () => setPending('status'),
            },
            {
              key: 'delete',
              icon: Trash2Icon,
              label: t('team.member.actions.delete'),
              hint: t('team.member.actions.deleteHint'),
              destructive: true,
              onSelect: () => setPending('delete'),
            },
          ],
        ]}
      />

      <ConfirmDialog
        open={pending === 'email'}
        onOpenChange={(open) => !open && close()}
        icon={MailIcon}
        title={tAccess('users.actions.email.title')}
        description={tAccess('users.actions.email.description', {
          name: member.displayName,
          email: member.email ?? '',
        })}
        confirmLabel={tAccess('users.actions.email.confirm')}
        pendingLabel={tAccess('users.actions.email.pending')}
        onReload={reload}
        errorAction={(error) =>
          problemCode(error) === 'CREDENTIALS_EMAIL_FAILED' ? (
            <Button variant="outline" className="w-full" onClick={() => setPending('copy')}>
              <CopyIcon aria-hidden />
              {tAccess('users.actions.email.copyInstead')}
            </Button>
          ) : null
        }
        onConfirm={async () => {
          const result = await teamIssueCredentials(member.id, {
            version: member.version,
            delivery: 'EMAIL',
          });
          storeMember(queryClient, result.member);
          toast.success(tAccess('users.actions.email.sent', { email: member.email ?? '' }));
        }}
      >
        <CredentialsNote />
      </ConfirmDialog>

      <ConfirmDialog
        open={pending === 'copy'}
        onOpenChange={(open) => !open && close()}
        icon={KeyRoundIcon}
        title={tAccess('users.actions.generate.title')}
        description={tAccess('users.actions.generate.description', { name: member.displayName })}
        confirmLabel={tAccess('users.actions.generate.confirm')}
        pendingLabel={tAccess('users.actions.generate.pending')}
        onReload={reload}
        onConfirm={async () => {
          const result = await teamIssueCredentials(member.id, {
            version: member.version,
            delivery: 'COPY',
          });
          storeMember(queryClient, result.member);
          if (result.password) setShared(shareOf(i18n, result.member, result.password));
        }}
      >
        <CredentialsNote />
      </ConfirmDialog>

      <ConfirmDialog
        open={pending === 'status'}
        onOpenChange={(open) => !open && close()}
        destructive={active}
        icon={active ? CircleSlashIcon : CircleCheckIcon}
        title={
          active ? tAccess('users.security.disableTitle') : tAccess('users.security.enableTitle')
        }
        description={
          active
            ? tAccess('users.security.disableDescription', { name: member.displayName })
            : tAccess('users.security.enableDescription', { name: member.displayName })
        }
        confirmLabel={
          active ? tAccess('users.security.disableAction') : tAccess('users.security.enableAction')
        }
        pendingLabel={
          active ? tAccess('users.security.disabling') : tAccess('users.security.enabling')
        }
        onReload={reload}
        onConfirm={async () => {
          const updated = active
            ? await teamDisable(member.id, { version: member.version })
            : await teamEnable(member.id, { version: member.version });
          storeMember(queryClient, updated);
          toast.success(
            active ? tAccess('users.security.disabled') : tAccess('users.security.enabled'),
          );
        }}
      />

      <ConfirmDialog
        open={pending === 'delete'}
        onOpenChange={(open) => !open && close()}
        destructive
        icon={Trash2Icon}
        title={t('team.member.deleteDialog.title')}
        description={t('team.member.deleteDialog.description', { name: member.displayName })}
        confirmLabel={t('team.member.deleteDialog.confirm')}
        pendingLabel={t('team.member.deleteDialog.pending')}
        onReload={reload}
        onConfirm={async () => {
          await teamDelete(member.id, { version: member.version });
          queryClient.removeQueries({ queryKey: getTeamGetQueryKey(member.id) });
          void queryClient.invalidateQueries({ queryKey: getTeamListQueryKey() });
          toast.success(t('team.member.deleteDialog.deleted', { name: member.displayName }));
          void navigate('/team');
        }}
      />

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
