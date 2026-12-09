import {
  adminRolesCreate,
  adminRolesDelete,
  adminRolesUpdate,
  getAdminRolesGetQueryKey,
  useAdminRolesCatalogue,
  useAdminRolesGet,
  type PermissionFeature,
  type PermissionLevel,
  type PermissionMap,
  type Role,
} from '@droppex/api-client';
import { AdminRolesCreateBody } from '@droppex/api-client/zod';
import { Alert, AlertDescription, AlertTitle } from '@droppex/ui/components/alert';
import { Button } from '@droppex/ui/components/button';
import { Input } from '@droppex/ui/components/input';
import { Label } from '@droppex/ui/components/label';
import { RadioGroup, RadioGroupItem } from '@droppex/ui/components/radio-group';
import { Switch } from '@droppex/ui/components/switch';
import { cn } from '@droppex/ui/lib/utils';
import { useQueryClient } from '@tanstack/react-query';
import {
  InfoIcon,
  LockIcon,
  SaveIcon,
  ShieldOffIcon,
  ShieldCheckIcon,
  Trash2Icon,
  TriangleAlertIcon,
  TruckIcon,
  UserRoundIcon,
} from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { API_PATHS, invalidatePaths } from '@/shared/api/invalidate';
import { ME_QUERY_KEY } from '@/shared/auth/session';
import { useMe } from '@/shared/auth/use-me';
import { CodeText } from '@/shared/components/code-text';
import { ConfirmDialog } from '@/shared/components/confirm-dialog';
import { Field } from '@/shared/components/field';
import { FormSection } from '@/shared/components/form-section';
import { PageHeader } from '@/shared/components/page-header';
import { DetailSkeleton, EmptyState, ErrorState, ProblemAlert } from '@/shared/components/states';
import { StatusPill } from '@/shared/components/status-pill';
import { SubmitButton } from '@/shared/components/submit-button';
import { UnsavedChangesGuard } from '@/shared/components/unsaved-changes';
import { problemCode, problemMessage } from '@/shared/errors';
import { LockableButton } from '@/shared/permissions/guards';
import { FEATURES } from '@/shared/permissions/permissions';
import { useCan } from '@/shared/permissions/use-can';
import { exceedsOwnRights } from '../users/access-rules';
import { AudiencePill } from '../users/user-pills';
import { PermissionMatrix } from './permission-matrix';
import { permissionDiff, SUPER_ADMIN_CODE } from './role-diff';

type Audience = Role['audience'];

const AUDIENCES = [
  { value: 'STAFF', icon: UserRoundIcon },
  { value: 'DRIVER', icon: TruckIcon },
] as const satisfies readonly { value: Audience; icon: unknown }[];

const NameSchema = AdminRolesCreateBody.shape.name;

/** Nouveau rôle personnalisé (`POST /admin/roles`, niveau Validation). */
export function RoleCreatePage() {
  const catalogue = useAdminRolesCatalogue({ query: { staleTime: 5 * 60_000 } });
  if (catalogue.isPending) return <DetailSkeleton />;
  if (catalogue.error)
    return <ErrorState error={catalogue.error} onRetry={() => void catalogue.refetch()} />;
  return <RoleEditor catalogue={catalogue.data.features} />;
}

/** Rôle existant : nom, double authentification, matrice des droits, suppression. */
export function RoleEditPage() {
  const { t } = useTranslation('access');
  const { id = '' } = useParams();
  const role = useAdminRolesGet(id);
  const catalogue = useAdminRolesCatalogue({ query: { staleTime: 5 * 60_000 } });

  if (role.isPending || catalogue.isPending) return <DetailSkeleton />;
  if (role.error) {
    const code = problemCode(role.error);
    if (code === 'NOT_FOUND' || code === 'VALIDATION_FAILED' || code === 'ROLE_NOT_FOUND') {
      return (
        <EmptyState
          icon={ShieldOffIcon}
          className="mt-6"
          title={t('roles.notFound.title')}
          description={t('roles.notFound.description')}
          action={
            <Button asChild variant="outline">
              <Link to="/admin/roles">{t('roles.backToList')}</Link>
            </Button>
          }
        />
      );
    }
    return <ErrorState error={role.error} onRetry={() => void role.refetch()} />;
  }
  if (catalogue.error)
    return <ErrorState error={catalogue.error} onRetry={() => void catalogue.refetch()} />;
  // Une nouvelle version (enregistrement, rechargement) repart d'un brouillon propre
  return (
    <RoleEditor key={role.data.version} role={role.data} catalogue={catalogue.data.features} />
  );
}

function RoleEditor({ role, catalogue }: { role?: Role; catalogue: PermissionFeature[] }) {
  const { t } = useTranslation('access');
  const me = useMe();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const canApprove = useCan(FEATURES.access, 'APPROVE');
  const audienceId = useId();

  const initialPermissions: PermissionMap = role?.permissions ?? {};
  const [name, setName] = useState(role?.name ?? '');
  const [nameError, setNameError] = useState<string>();
  const [audience, setAudience] = useState<Audience>(role?.audience ?? 'STAFF');
  const [mfaRequired, setMfaRequired] = useState(role?.mfaRequired ?? false);
  const [draft, setDraft] = useState<PermissionMap>(initialPermissions);
  const [error, setError] = useState<unknown>(null);
  const [pending, setPending] = useState(false);
  const [confirm, setConfirm] = useState<'mfa' | 'delete' | null>(null);
  // Navigation après création ou suppression, une fois le garde de saisie levé
  const [leaveTo, setLeaveTo] = useState<string | null>(null);

  const isSuperAdmin = role?.code === SUPER_ADMIN_CODE;
  // Garde-fou n° 1 : un rôle plus fort que soi n'est pas administrable
  const beyondMe = role ? exceedsOwnRights(role.permissions, me.permissions) : false;
  const readOnly = !canApprove || beyondMe;
  const matrixLocked = readOnly || isSuperAdmin;

  const diff = permissionDiff(initialPermissions, draft);
  const changed = new Set(Object.keys(diff));
  const trimmedName = name.trim();
  const nameChanged = trimmedName !== (role?.name ?? '');
  const mfaChanged = mfaRequired !== (role?.mfaRequired ?? false);
  const changeCount = changed.size + (nameChanged ? 1 : 0) + (mfaChanged ? 1 : 0);
  const dirty = changeCount > 0 && leaveTo === null;
  const enablesMfa = Boolean(role) && mfaChanged && mfaRequired;

  useEffect(() => {
    if (leaveTo) void navigate(leaveTo, { replace: true });
  }, [leaveTo, navigate]);

  const onLevelChange = (feature: string, level: PermissionLevel) =>
    setDraft((current) => ({ ...current, [feature]: level }));

  const reset = () => {
    setName(role?.name ?? '');
    setNameError(undefined);
    setMfaRequired(role?.mfaRequired ?? false);
    setDraft(initialPermissions);
    setError(null);
  };

  const validateName = (): boolean => {
    const parsed = NameSchema.safeParse(trimmedName);
    setNameError(parsed.success ? undefined : parsed.error.issues[0]?.message);
    return parsed.success;
  };

  const save = async () => {
    setPending(true);
    setError(null);
    try {
      if (!role) {
        // Seuls les droits accordés sont envoyés ; les autres restent Masqué
        const granted = Object.fromEntries(
          Object.entries(diff).filter(([, level]) => level !== 'HIDDEN'),
        );
        const created = await adminRolesCreate({
          name: trimmedName,
          audience,
          mfaRequired,
          permissions: granted,
        });
        await invalidatePaths(queryClient, API_PATHS.roles);
        toast.success(t('roles.created', { name: created.name }));
        setLeaveTo(`/admin/roles/${created.id}`);
        return;
      }
      const updated = await adminRolesUpdate(role.id, {
        version: role.version,
        ...(nameChanged ? { name: trimmedName } : {}),
        ...(mfaChanged ? { mfaRequired } : {}),
        ...(changed.size > 0 ? { permissions: diff } : {}),
      });
      queryClient.setQueryData(getAdminRolesGetQueryKey(role.id), updated);
      // Titulaires : nouveaux droits au prochain appel (auth_version) ; l'utilisateur peut en être un
      void invalidatePaths(queryClient, API_PATHS.roles, API_PATHS.users);
      void queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] === 'infinite' });
      void queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY });
      toast.success(t('roles.saved', { name: updated.name }));
    } catch (caught) {
      if (problemCode(caught) === 'ROLE_NAME_TAKEN') setNameError(problemMessage(t, caught));
      else setError(caught);
    } finally {
      setPending(false);
    }
  };

  const submit = () => {
    if (!validateName()) return;
    if (enablesMfa && role && role.holders > 0) {
      setConfirm('mfa');
      return;
    }
    void save();
  };

  const title = role ? role.name : t('roles.new');

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-24">
      <PageHeader
        title={title}
        documentTitle={title}
        description={role ? undefined : t('roles.newDescription')}
        badges={
          role && (
            <>
              {role.isSystem ? (
                <StatusPill tone="neutral" icon={<LockIcon aria-hidden />}>
                  {t('roles.system')}
                </StatusPill>
              ) : (
                <StatusPill tone="brand">{t('roles.custom')}</StatusPill>
              )}
              <AudiencePill audience={role.audience} />
              {role.code && (
                <CodeText className="text-xs text-muted-foreground">{role.code}</CodeText>
              )}
            </>
          )
        }
        breadcrumbs={[
          { label: t('nav:groups.access') },
          { label: t('roles.title'), to: '/admin/roles' },
          { label: title },
        ]}
        actions={
          role &&
          !role.isSystem &&
          canApprove &&
          !beyondMe && (
            <LockableButton
              variant="outline"
              className="text-destructive"
              lockedReason={
                role.holders > 0 ? t('roles.deleteInUse', { count: role.holders }) : null
              }
              onClick={() => setConfirm('delete')}
            >
              <Trash2Icon aria-hidden />
              {t('roles.delete')}
            </LockableButton>
          )
        }
      />

      {isSuperAdmin && (
        <Alert>
          <LockIcon aria-hidden />
          <AlertTitle>{t('roles.superAdmin.title')}</AlertTitle>
          <AlertDescription>{t('roles.superAdmin.description')}</AlertDescription>
        </Alert>
      )}
      {beyondMe && (
        <Alert>
          <InfoIcon aria-hidden />
          <AlertTitle>{t('roles.beyondMe.title')}</AlertTitle>
          <AlertDescription>{t('roles.beyondMe.description')}</AlertDescription>
        </Alert>
      )}
      {role && role.holders > 0 && !readOnly && (
        <p className="text-sm text-muted-foreground">
          {t('roles.liveImpact', { count: role.holders })}{' '}
          <Link
            to={`/admin/users?roleId=${role.id}`}
            className="font-medium text-brand-700 underline-offset-4 hover:underline dark:text-brand-300"
          >
            {t('roles.seeHolders')}
          </Link>
        </p>
      )}
      {error !== null && (
        <ProblemAlert
          error={error}
          onReload={
            role
              ? () =>
                  void queryClient.invalidateQueries({
                    queryKey: getAdminRolesGetQueryKey(role.id),
                  })
              : undefined
          }
        />
      )}

      <form
        id="role-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        className="space-y-6"
      >
        <FormSection title={t('roles.form.general')}>
          <Field label={t('roles.form.name')} required error={nameError}>
            {(control) => (
              <Input
                {...control}
                value={name}
                onChange={(event) => setName(event.target.value)}
                onBlur={() => name && validateName()}
                maxLength={120}
                disabled={readOnly}
                autoFocus={!role}
              />
            )}
          </Field>
          {!role && (
            <fieldset className="space-y-2">
              <legend className="text-xs font-semibold">
                {t('roles.form.audience')}
                <span className="text-destructive" aria-hidden>
                  *
                </span>
              </legend>
              <RadioGroup
                value={audience}
                onValueChange={(value) => setAudience(value as Audience)}
                className="grid gap-2 sm:grid-cols-2"
              >
                {AUDIENCES.map(({ value, icon: Icon }) => (
                  <label
                    key={value}
                    htmlFor={`${audienceId}-${value}`}
                    className={cn(
                      'flex cursor-pointer items-start gap-3 rounded-xl border bg-card p-3 transition-colors duration-150 hover:bg-muted/50',
                      audience === value && 'border-primary ring-2 ring-primary/20',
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
                        {t(`roles.form.audienceHelp.${value}`)}
                      </span>
                    </span>
                  </label>
                ))}
              </RadioGroup>
              <p className="text-xs text-muted-foreground">{t('roles.form.audienceFixed')}</p>
            </fieldset>
          )}
          <div className="flex items-start justify-between gap-4 rounded-xl border p-4">
            <div className="space-y-1">
              <Label
                htmlFor={`${audienceId}-mfa`}
                className="flex items-center gap-1.5 text-sm font-medium"
              >
                <ShieldCheckIcon className="size-4 text-muted-foreground" aria-hidden />
                {t('roles.form.mfaRequired')}
              </Label>
              <p className="text-xs text-muted-foreground">{t('roles.form.mfaRequiredHelp')}</p>
              {enablesMfa && role && role.holders > 0 && (
                <p className="flex items-center gap-1.5 text-xs font-medium text-warning">
                  <TriangleAlertIcon className="size-3.5" aria-hidden />
                  {t('roles.form.mfaEnableImpact', { count: role.holders })}
                </p>
              )}
            </div>
            <Switch
              id={`${audienceId}-mfa`}
              checked={mfaRequired}
              onCheckedChange={setMfaRequired}
              disabled={readOnly}
            />
          </div>
        </FormSection>

        <FormSection
          title={t('roles.form.permissions')}
          description={t(isSuperAdmin ? 'roles.superAdmin.short' : 'roles.form.permissionsHelp')}
        >
          <PermissionMatrix
            catalogue={catalogue}
            value={draft}
            onChange={matrixLocked ? undefined : onLevelChange}
            ownPermissions={me.permissions}
            changed={changed}
          />
        </FormSection>
      </form>

      {!readOnly && (changeCount > 0 || !role) && (
        <div
          role="region"
          aria-label={t('roles.saveBar')}
          className="sticky bottom-0 z-10 -mx-4 border-t bg-background/95 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/80 sm:-mx-6 sm:px-6"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
            <p className="text-sm text-muted-foreground sm:me-auto" aria-live="polite">
              {changeCount > 0 ? t('roles.changes', { count: changeCount }) : t('roles.noChanges')}
            </p>
            {changeCount > 0 && (
              <Button type="button" variant="ghost" onClick={reset} disabled={pending}>
                {t('ui:actions.cancel')}
              </Button>
            )}
            <SubmitButton
              form="role-form"
              pending={pending}
              pendingLabel={role ? t('ui:actions.saving') : t('ui:actions.creating')}
              disabled={changeCount === 0 && Boolean(role)}
              icon={<SaveIcon aria-hidden />}
            >
              {role ? t('ui:actions.save') : t('roles.createAction')}
            </SubmitButton>
          </div>
        </div>
      )}

      <UnsavedChangesGuard when={dirty} />

      {role && (
        <>
          <ConfirmDialog
            open={confirm === 'mfa'}
            onOpenChange={(open) => !open && setConfirm(null)}
            icon={ShieldCheckIcon}
            title={t('roles.mfaConfirm.title')}
            description={t('roles.mfaConfirm.description', {
              name: role.name,
              count: role.holders,
            })}
            confirmLabel={t('ui:actions.save')}
            pendingLabel={t('ui:actions.saving')}
            onConfirm={async () => {
              setConfirm(null);
              await save();
            }}
          />
          <ConfirmDialog
            open={confirm === 'delete'}
            onOpenChange={(open) => !open && setConfirm(null)}
            destructive
            icon={Trash2Icon}
            title={t('roles.deleteConfirm.title')}
            description={t('roles.deleteConfirm.description', { name: role.name })}
            confirmLabel={t('roles.delete')}
            pendingLabel={t('roles.deleting')}
            onReload={() =>
              void queryClient.invalidateQueries({ queryKey: getAdminRolesGetQueryKey(role.id) })
            }
            onConfirm={async () => {
              await adminRolesDelete(role.id, { version: role.version });
              queryClient.removeQueries({ queryKey: getAdminRolesGetQueryKey(role.id) });
              await invalidatePaths(queryClient, API_PATHS.roles);
              toast.success(t('roles.deleted', { name: role.name }));
              setLeaveTo('/admin/roles');
            }}
          />
        </>
      )}
    </div>
  );
}
