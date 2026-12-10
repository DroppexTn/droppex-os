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
import { RadioGroup, RadioGroupItem } from '@droppex/ui/components/radio-group';
import { cn } from '@droppex/ui/lib/utils';
import { useQueryClient } from '@tanstack/react-query';
import {
  InfoIcon,
  LockIcon,
  SaveIcon,
  ShieldCheckIcon,
  ShieldIcon,
  ShieldOffIcon,
  Trash2Icon,
  TruckIcon,
  UserRoundIcon,
} from 'lucide-react';
import { useEffect, useId, useState, type ComponentType } from 'react';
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
import { SCOPE_KIND_ICONS, ScopeKindPill } from '@/shared/components/scope-kind-pill';
import { LockableButton } from '@/shared/permissions/guards';
import { FEATURES } from '@/shared/permissions/permissions';
import { useCan } from '@/shared/permissions/use-can';
import { ROLE_SCOPE_KINDS, type RoleScopeKind } from '@/shared/scope-kind';
import { exceedsOwnRights } from '../users/access-rules';
import { AudiencePill } from '../users/user-pills';
import { RoleKindPill } from './role-kind-pill';
import { PermissionMatrix } from './permission-matrix';
import { permissionDiff, SUPER_ADMIN_CODE } from './role-diff';

type Audience = Role['audience'];

const AUDIENCES = [
  { value: 'STAFF', icon: UserRoundIcon },
  { value: 'DRIVER', icon: TruckIcon },
] as const satisfies readonly { value: Audience; icon: unknown }[];

/** Sensibilité du rôle : 2FA proposée à la création des comptes (décisions n° 55 et 56) */
const SENSITIVITIES = [
  { value: 'STANDARD', icon: ShieldIcon },
  { value: 'SENSITIVE', icon: ShieldCheckIcon },
] as const;

const NameSchema = AdminRolesCreateBody.shape.name;

/** Choix exclusif présenté en cartes (type de comptes, sensibilité) */
function RadioCards<T extends string>({
  id,
  value,
  onChange,
  options,
  disabled,
  className,
}: {
  id: string;
  value: T;
  onChange: (value: T) => void;
  options: readonly {
    value: T;
    icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
    label: string;
    help: string;
  }[];
  disabled?: boolean;
  /** Colonnes de la grille (deux dès 640 px par défaut) */
  className?: string;
}) {
  return (
    <RadioGroup
      value={value}
      onValueChange={(next) => onChange(next as T)}
      disabled={disabled}
      className={cn('grid gap-2', className ?? 'sm:grid-cols-2')}
    >
      {options.map(({ value: option, icon: Icon, label, help }) => (
        <label
          key={option}
          htmlFor={`${id}-${option}`}
          className={cn(
            'flex min-h-11 items-start gap-3 rounded-xl border bg-card p-3 transition-colors duration-150',
            disabled ? 'cursor-not-allowed opacity-70' : 'cursor-pointer hover:bg-muted/50',
            value === option && 'border-primary ring-2 ring-primary/20',
          )}
        >
          <RadioGroupItem id={`${id}-${option}`} value={option} className="mt-0.5" />
          <span className="space-y-0.5">
            <span className="flex items-center gap-1.5 text-sm font-medium">
              <Icon className="size-4 text-muted-foreground" aria-hidden />
              {label}
            </span>
            <span className="block text-xs text-muted-foreground">{help}</span>
          </span>
        </label>
      ))}
    </RadioGroup>
  );
}

/** Nouveau rôle personnalisé (`POST /admin/roles`, niveau Validation). */
export function RoleCreatePage() {
  const catalogue = useAdminRolesCatalogue({ query: { staleTime: 5 * 60_000 } });
  if (catalogue.isPending) return <DetailSkeleton />;
  if (catalogue.error)
    return <ErrorState error={catalogue.error} onRetry={() => void catalogue.refetch()} />;
  return <RoleEditor catalogue={catalogue.data.features} />;
}

/** Rôle existant : nom, sensibilité (décision n° 56), matrice des droits, suppression. */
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
  const sensitivityId = useId();
  const scopeKindId = useId();

  const initialPermissions: PermissionMap = role?.permissions ?? {};
  const [name, setName] = useState(role?.name ?? '');
  const [nameError, setNameError] = useState<string>();
  const [audience, setAudience] = useState<Audience>(role?.audience ?? 'STAFF');
  const [mfaRequired, setMfaRequired] = useState(role?.mfaRequired ?? false);
  const initialScopeKind: RoleScopeKind = role?.scopeKind ?? 'SINGLE_BRANCH';
  const [scopeKind, setScopeKind] = useState<RoleScopeKind>(initialScopeKind);
  const [draft, setDraft] = useState<PermissionMap>(initialPermissions);
  const [error, setError] = useState<unknown>(null);
  const [pending, setPending] = useState(false);
  const [confirm, setConfirm] = useState<'delete' | null>(null);
  // Navigation après création ou suppression, une fois le garde de saisie levé
  const [leaveTo, setLeaveTo] = useState<string | null>(null);

  const isSuperAdmin = role?.code === SUPER_ADMIN_CODE;
  // Garde-fou n° 1 : un rôle plus fort que soi n'est pas administrable
  const beyondMe = role ? exceedsOwnRights(role.permissions, me.permissions) : false;
  const readOnly = !canApprove || beyondMe;
  const matrixLocked = readOnly || isSuperAdmin;
  // Décision n° 59 : Super Admin toujours global, livreur toujours une seule agence (décision n° 58)
  const scopeKindLocked = isSuperAdmin || audience === 'DRIVER';

  const diff = permissionDiff(initialPermissions, draft);
  const changed = new Set(Object.keys(diff));
  const trimmedName = name.trim();
  const nameChanged = trimmedName !== (role?.name ?? '');
  const sensitivityChanged = mfaRequired !== (role?.mfaRequired ?? false);
  const scopeKindChanged = Boolean(role) && scopeKind !== initialScopeKind;
  const changeCount =
    changed.size +
    (nameChanged ? 1 : 0) +
    (sensitivityChanged ? 1 : 0) +
    (scopeKindChanged ? 1 : 0);
  const dirty = changeCount > 0 && leaveTo === null;

  useEffect(() => {
    if (leaveTo) void navigate(leaveTo, { replace: true });
  }, [leaveTo, navigate]);

  const onLevelChange = (feature: string, level: PermissionLevel) =>
    setDraft((current) => ({ ...current, [feature]: level }));

  const reset = () => {
    setName(role?.name ?? '');
    setNameError(undefined);
    setMfaRequired(role?.mfaRequired ?? false);
    setScopeKind(initialScopeKind);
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
          scopeKind: audience === 'DRIVER' ? 'SINGLE_BRANCH' : scopeKind,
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
        ...(sensitivityChanged ? { mfaRequired } : {}),
        ...(scopeKindChanged ? { scopeKind } : {}),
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
              <RoleKindPill system={role.isSystem} withHint />
              <AudiencePill audience={role.audience} />
              {role.scopeKind && <ScopeKindPill kind={role.scopeKind} />}
              {role.mfaRequired && (
                <StatusPill tone="success" icon={<ShieldCheckIcon aria-hidden />}>
                  {t('roles.sensitive')}
                </StatusPill>
              )}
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
              <RadioCards
                id={audienceId}
                value={audience}
                onChange={(value) => {
                  setAudience(value);
                  if (value === 'DRIVER') setScopeKind('SINGLE_BRANCH');
                }}
                options={AUDIENCES.map(({ value, icon }) => ({
                  value,
                  icon,
                  label: t(`audience.${value}`),
                  help: t(`roles.form.audienceHelp.${value}`),
                }))}
              />
              <p className="text-xs text-muted-foreground">{t('roles.form.audienceFixed')}</p>
            </fieldset>
          )}
          <fieldset className="space-y-2" aria-describedby={`${sensitivityId}-help`}>
            <legend className="text-xs font-semibold">{t('roles.form.sensitivity')}</legend>
            <p id={`${sensitivityId}-help`} className="text-xs text-muted-foreground">
              {t(isSuperAdmin ? 'roles.form.sensitivityLocked' : 'roles.form.sensitivityHelp')}
            </p>
            <RadioCards
              id={sensitivityId}
              value={mfaRequired ? 'SENSITIVE' : 'STANDARD'}
              onChange={(value) => setMfaRequired(value === 'SENSITIVE')}
              disabled={readOnly || isSuperAdmin}
              options={SENSITIVITIES.map(({ value, icon }) => ({
                value,
                icon,
                label: t(`roles.form.sensitivityOptions.${value}.label`),
                help: t(`roles.form.sensitivityOptions.${value}.help`),
              }))}
            />
            {role && sensitivityChanged && role.holders > 0 && (
              // Décision n° 55 : la 2FA des comptes existants ne suit pas la sensibilité du rôle
              <p className="flex items-start gap-1.5 text-xs text-muted-foreground" role="status">
                <InfoIcon className="mt-px size-3.5 shrink-0" aria-hidden />
                {t('roles.form.sensitivityExisting', { count: role.holders })}
              </p>
            )}
          </fieldset>
          <fieldset className="space-y-2" aria-describedby={`${scopeKindId}-help`}>
            <legend className="text-xs font-semibold">{t('roles.form.scopeKind')}</legend>
            <p id={`${scopeKindId}-help`} className="text-xs text-muted-foreground">
              {t(
                isSuperAdmin
                  ? 'roles.form.scopeKindSuperAdmin'
                  : audience === 'DRIVER'
                    ? 'roles.form.scopeKindDriver'
                    : 'roles.form.scopeKindHelp',
              )}
            </p>
            <RadioCards
              id={scopeKindId}
              value={scopeKind}
              onChange={setScopeKind}
              disabled={readOnly || scopeKindLocked}
              className="lg:grid-cols-3"
              options={ROLE_SCOPE_KINDS.map((value) => ({
                value,
                icon: SCOPE_KIND_ICONS[value],
                label: t(`scopeKind.${value}.label`),
                help: t(`scopeKind.${value}.help`),
              }))}
            />
            {role && scopeKindChanged && role.holders > 0 && (
              // Décision n° 59 : changer le type d'un rôle ne modifie aucun compte
              <p className="flex items-start gap-1.5 text-xs text-muted-foreground" role="status">
                <InfoIcon className="mt-px size-3.5 shrink-0" aria-hidden />
                {t('roles.form.scopeKindExisting', { count: role.holders })}
              </p>
            )}
          </fieldset>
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
