import {
  adminUsersSetRoles,
  adminUsersSetScopes,
  useAdminRolesCatalogue,
  useAdminRolesList,
  type AdminUser,
} from '@droppex/api-client';
import { Button } from '@droppex/ui/components/button';
import { Skeleton } from '@droppex/ui/components/skeleton';
import { SaveIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { FormSection } from '@/shared/components/form-section';
import { ProblemAlert } from '@/shared/components/states';
import { SubmitButton } from '@/shared/components/submit-button';
import { FEATURES } from '@/shared/permissions/permissions';
import { useCan } from '@/shared/permissions/use-can';
import { PermissionMatrix } from '../roles/permission-matrix';
import { rolesForAudience, scopeValueOf, toScopes, type ScopeValue } from './access-rules';
import { RolePicker } from './role-picker';
import { ScopeEditor } from './scope-editor';
import { useUserCache } from './use-user-cache';

/**
 * Rôles, périmètre et droits effectifs d'un compte. Attribuer des rôles ou un périmètre demande le
 * niveau Validation (décision n° 50) ; le changement s'applique sans déconnexion (`auth_version`).
 */
export function UserAccessTab({ user, self }: { user: AdminUser; self: boolean }) {
  const { t } = useTranslation('access');
  const canApprove = useCan(FEATURES.access, 'APPROVE');
  const readOnly = !canApprove || self;
  return (
    <div className="max-w-4xl space-y-6">
      <RolesSection key={`roles-${user.version}`} user={user} readOnly={readOnly} self={self} />
      <ScopeSection key={`scope-${user.version}`} user={user} readOnly={readOnly} self={self} />
      <EffectiveRights user={user} />
      {readOnly && !self && (
        <p className="text-sm text-muted-foreground">{t('users.approveRequired')}</p>
      )}
    </div>
  );
}

function RolesSection({
  user,
  readOnly,
  self,
}: {
  user: AdminUser;
  readOnly: boolean;
  self: boolean;
}) {
  const { t } = useTranslation('access');
  const roles = useAdminRolesList({ query: { staleTime: 60_000 } });
  const cache = useUserCache();
  const initial = user.roles.map((role) => role.id);
  const [value, setValue] = useState<string[]>(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const dirty = value.length !== initial.length || value.some((id) => !initial.includes(id));

  const save = async () => {
    setPending(true);
    setError(null);
    try {
      cache.store(await adminUsersSetRoles(user.id, { version: user.version, roleIds: value }));
      toast.success(t('users.rolesSaved'));
    } catch (caught) {
      setError(caught);
    } finally {
      setPending(false);
    }
  };

  return (
    <FormSection
      title={t('users.form.roles')}
      description={t(self ? 'users.self.short' : 'users.form.rolesLiveHelp')}
    >
      {error !== null && <ProblemAlert error={error} onReload={() => void cache.reload(user.id)} />}
      <RolePicker
        roles={rolesForAudience(roles.data, user.audience)}
        isLoading={roles.isPending}
        value={value}
        onChange={setValue}
        disabled={readOnly}
      />
      {!readOnly && (
        <SectionActions
          dirty={dirty}
          pending={pending}
          onReset={() => setValue(initial)}
          onSave={() => void save()}
          invalid={value.length === 0}
          invalidLabel={t('ui:form.chooseOne')}
        />
      )}
    </FormSection>
  );
}

function ScopeSection({
  user,
  readOnly,
  self,
}: {
  user: AdminUser;
  readOnly: boolean;
  self: boolean;
}) {
  const { t } = useTranslation('access');
  const cache = useUserCache();
  const initial = scopeValueOf(user.scopes);
  const [value, setValue] = useState<ScopeValue>(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const dirty =
    value.mode !== initial.mode ||
    value.branchIds.length !== initial.branchIds.length ||
    value.branchIds.some((id) => !initial.branchIds.includes(id));
  const invalid = value.mode === 'BRANCH' && value.branchIds.length === 0;

  const save = async () => {
    setPending(true);
    setError(null);
    try {
      cache.store(
        await adminUsersSetScopes(user.id, { version: user.version, scopes: toScopes(value) }),
      );
      toast.success(t('users.scopeSaved'));
    } catch (caught) {
      setError(caught);
    } finally {
      setPending(false);
    }
  };

  return (
    <FormSection
      title={t('scope.title')}
      description={t(self ? 'users.self.short' : 'scope.description')}
    >
      {error !== null && <ProblemAlert error={error} onReload={() => void cache.reload(user.id)} />}
      <ScopeEditor value={value} onChange={setValue} audience={user.audience} disabled={readOnly} />
      {!readOnly && (
        <SectionActions
          dirty={dirty}
          pending={pending}
          onReset={() => setValue(initial)}
          onSave={() => void save()}
          invalid={invalid}
          invalidLabel={t('scope.branchRequired')}
        />
      )}
    </FormSection>
  );
}

function SectionActions({
  dirty,
  pending,
  onReset,
  onSave,
  invalid,
  invalidLabel,
}: {
  dirty: boolean;
  pending: boolean;
  onReset: () => void;
  onSave: () => void;
  invalid: boolean;
  invalidLabel: string;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-2 border-t pt-4 sm:flex-row sm:items-center sm:justify-end">
      {dirty && invalid && <p className="me-auto text-xs text-destructive">{invalidLabel}</p>}
      {dirty && (
        <Button type="button" variant="ghost" onClick={onReset} disabled={pending}>
          {t('ui:actions.cancel')}
        </Button>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onSave();
        }}
      >
        <SubmitButton
          pending={pending}
          pendingLabel={t('ui:actions.saving')}
          disabled={!dirty || invalid}
          icon={<SaveIcon aria-hidden />}
          className="w-full sm:w-auto"
        >
          {t('ui:actions.save')}
        </SubmitButton>
      </form>
    </div>
  );
}

/** Droits effectifs : le plus fort de chaque fonction parmi les rôles du compte (DAT §10). */
function EffectiveRights({ user }: { user: AdminUser }) {
  const { t } = useTranslation('access');
  const catalogue = useAdminRolesCatalogue({ query: { staleTime: 5 * 60_000 } });
  return (
    <FormSection title={t('users.effectiveRights')} description={t('users.effectiveRightsHelp')}>
      {catalogue.isPending ? (
        <Skeleton className="h-40 w-full rounded-2xl" />
      ) : catalogue.data ? (
        <PermissionMatrix catalogue={catalogue.data.features} value={user.permissions} hideHidden />
      ) : null}
    </FormSection>
  );
}
