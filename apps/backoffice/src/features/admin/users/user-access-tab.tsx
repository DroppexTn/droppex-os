import {
  adminUsersSetRoles,
  adminUsersSetScopes,
  useAdminRolesCatalogue,
  useAdminRolesList,
  type AdminUser,
} from '@droppex/api-client';
import { Alert, AlertDescription, AlertTitle } from '@droppex/ui/components/alert';
import { Button } from '@droppex/ui/components/button';
import { Skeleton } from '@droppex/ui/components/skeleton';
import { SaveIcon, TriangleAlertIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useMe } from '@/shared/auth/use-me';
import { FormSection, FormSubsection } from '@/shared/components/form-section';
import { ProblemAlert } from '@/shared/components/states';
import { SubmitButton } from '@/shared/components/submit-button';
import { FEATURES } from '@/shared/permissions/permissions';
import { useCan } from '@/shared/permissions/use-can';
import { fitScopeToKind, scopeMatchesKind, type ScopeValue } from '@/shared/scope-kind';
import { PermissionMatrix } from '../roles/permission-matrix';
import {
  canGrantGlobal,
  rolesForAudience,
  scopeRuleOf,
  scopeValueOf,
  toScopes,
} from './access-rules';
import { RolePicker } from './role-picker';
import { ScopeEditor } from './scope-editor';
import { useUserCache } from './use-user-cache';

/**
 * Rôles, périmètre et droits effectifs d'un compte. Attribuer des rôles ou un périmètre demande le
 * niveau Validation (décision n° 50) ; le changement s'applique sans déconnexion (`auth_version`). Le
 * périmètre est imposé par les rôles (décision n° 59) : rôles et périmètre s'enregistrent ensemble.
 */
export function UserAccessTab({ user, self }: { user: AdminUser; self: boolean }) {
  const { t } = useTranslation('access');
  const canApprove = useCan(FEATURES.access, 'APPROVE');
  const readOnly = !canApprove || self;
  return (
    <div className="max-w-4xl space-y-6">
      <AccessSection key={`access-${user.version}`} user={user} readOnly={readOnly} self={self} />
      <EffectiveRights user={user} />
      {readOnly && !self && (
        <p className="text-sm text-muted-foreground">{t('users.approveRequired')}</p>
      )}
    </div>
  );
}

function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}

function AccessSection({
  user,
  readOnly,
  self,
}: {
  user: AdminUser;
  readOnly: boolean;
  self: boolean;
}) {
  const { t } = useTranslation('access');
  const me = useMe();
  const roles = useAdminRolesList({ query: { staleTime: 60_000 } });
  const cache = useUserCache();
  const audienceRoles = rolesForAudience(roles.data, user.audience);
  const initialRoles = user.roles.map((role) => role.id);
  const initialScope = scopeValueOf(user.scopes);
  const [roleIds, setRoleIds] = useState<string[]>(initialRoles);
  const [scope, setScope] = useState<ScopeValue>(initialScope);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const rule = scopeRuleOf(audienceRoles, roleIds);
  const initialRule = scopeRuleOf(audienceRoles, initialRoles);
  // Compte qui ne respecte plus la règle (type d'un rôle changé depuis, décision n° 59)
  const mismatch =
    roles.isSuccess &&
    initialRule.kind !== null &&
    !scopeMatchesKind(initialScope, initialRule.kind);
  const rolesDirty = !sameIds(roleIds, initialRoles);
  const scopeDirty =
    scope.mode !== initialScope.mode || !sameIds(scope.branchIds, initialScope.branchIds);
  const dirty = rolesDirty || scopeDirty;

  const invalidLabel =
    roleIds.length === 0
      ? t('ui:form.chooseOne')
      : rule.kind && !scopeMatchesKind(scope, rule.kind)
        ? t(rule.kind === 'SINGLE_BRANCH' ? 'scope.singleRequired' : 'scope.branchRequired')
        : rule.kind === 'GLOBAL' && scopeDirty && !canGrantGlobal(me)
          ? t('scope.globalNotAllowed')
          : null;

  const changeRoles = (ids: string[]) => {
    setRoleIds(ids);
    setScope((current) => fitScopeToKind(current, scopeRuleOf(audienceRoles, ids).kind));
  };

  const save = async () => {
    setPending(true);
    setError(null);
    try {
      const saved = rolesDirty
        ? await adminUsersSetRoles(user.id, {
            version: user.version,
            roleIds,
            ...(scopeDirty && { scopes: toScopes(scope) }),
          })
        : await adminUsersSetScopes(user.id, { version: user.version, scopes: toScopes(scope) });
      cache.store(saved);
      toast.success(t('users.accessSaved'));
    } catch (caught) {
      setError(caught);
    } finally {
      setPending(false);
    }
  };

  return (
    <FormSection
      title={t('users.form.accessTitle')}
      description={t(self ? 'users.self.short' : 'users.form.rolesLiveHelp')}
    >
      {error !== null && <ProblemAlert error={error} onReload={() => void cache.reload(user.id)} />}
      {mismatch && (
        <Alert className="border-warning/40 bg-warning/5 text-foreground">
          <TriangleAlertIcon aria-hidden className="text-warning" />
          <AlertTitle>{t('users.scopeMismatch.title')}</AlertTitle>
          <AlertDescription>
            {t('users.scopeMismatch.description', {
              kind: t(`scopeKind.${initialRule.kind}.label`),
            })}
          </AlertDescription>
        </Alert>
      )}
      <RolePicker
        roles={audienceRoles}
        isLoading={roles.isPending}
        value={roleIds}
        onChange={changeRoles}
        disabled={readOnly}
      />
      <FormSubsection title={t('scope.title')} description={t('scope.description')}>
        <ScopeEditor
          value={scope}
          onChange={setScope}
          kind={rule.kind}
          imposedBy={rule.imposedBy}
          mixed={rule.mixed}
          disabled={readOnly}
        />
      </FormSubsection>
      {!readOnly && (
        <SectionActions
          dirty={dirty}
          pending={pending}
          onReset={() => {
            setRoleIds(initialRoles);
            setScope(initialScope);
          }}
          onSave={() => void save()}
          invalid={invalidLabel !== null}
          invalidLabel={invalidLabel ?? ''}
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
