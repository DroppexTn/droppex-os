import {
  useAccountsListTeam,
  useAccountsSubAccountsList,
  type Account,
  type SubAccount,
  type TeamMember,
} from '@droppex/api-client';
import { formatDate, type Language } from '@droppex/i18n';
import type { TFunction } from 'i18next';
import { Alert, AlertDescription, AlertTitle } from '@droppex/ui/components/alert';
import { Skeleton } from '@droppex/ui/components/skeleton';
import { CrownIcon, LockIcon, UsersRoundIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { FormSection } from '@/shared/components/form-section';
import { EmptyState, ErrorState } from '@/shared/components/states';
import { StatusPill } from '@/shared/components/status-pill';
import { UserAvatar } from '@/shared/components/user-avatar';

/**
 * Équipe du compte Pro Sender, en lecture (DS-04 §3, décision n° 106) : le gérant la gère seul
 * depuis le portail ; le personnel voit le propriétaire, puis chaque collaborateur avec son profil,
 * son état, ses boutiques affectées (DS-04 §3.1 ligne 9) et sa dernière connexion. Compte
 * Dropship Lite : équipe conservée, gestion gelée (décision n° 107).
 */
export function AccountTeamTab({ account }: { account: Account }) {
  const { t } = useTranslation('accounts');
  const members = useAccountsListTeam(account.id);
  const shops = useAccountsSubAccountsList(account.id);
  const frozen = account.offer !== 'PRO';

  return (
    <div className="max-w-4xl space-y-4">
      {frozen && (
        <Alert>
          <LockIcon aria-hidden />
          <AlertTitle>{t('team.frozen.title')}</AlertTitle>
          <AlertDescription>
            <p>{t('team.frozen.description')}</p>
          </AlertDescription>
        </Alert>
      )}
      <FormSection title={t('team.title')} description={t('team.description')}>
        {members.isPending ? (
          <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-3" aria-busy>
            {[0, 1, 2].map((i) => (
              <li key={i}>
                <Skeleton className="h-24 rounded-xl" />
              </li>
            ))}
          </ul>
        ) : members.error ? (
          <ErrorState error={members.error} onRetry={() => void members.refetch()} />
        ) : (
          <>
            <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-3">
              {members.data.map((member) => (
                <MemberCard key={member.id} member={member} shops={shops.data} />
              ))}
            </ul>
            {members.data.every((member) => member.owner) && (
              <EmptyState
                icon={UsersRoundIcon}
                title={t('team.empty')}
                description={t('team.emptyHelp')}
              />
            )}
          </>
        )}
      </FormSection>
    </div>
  );
}

/** Boutiques affectées, en texte : « Toutes les boutiques » sans affectation, sinon les noms connus */
function assignedShops(
  member: TeamMember,
  shops: readonly SubAccount[] | undefined,
  t: TFunction<'accounts'>,
): string {
  if (member.subAccountIds.length === 0) return t('team.allShops');
  const names = member.subAccountIds
    .map((id) => shops?.find((shop) => shop.id === id)?.businessName)
    .filter((name): name is string => Boolean(name));
  return names.length > 0
    ? names.join(', ')
    : t('team.shopsCount', { count: member.subAccountIds.length });
}

function MemberCard({
  member,
  shops,
}: {
  member: TeamMember;
  shops: readonly SubAccount[] | undefined;
}) {
  const { t, i18n } = useTranslation('accounts');
  const language = i18n.language as Language;
  return (
    <li className="flex items-center gap-3 rounded-xl border bg-card p-3">
      <UserAvatar name={member.displayName} size="md" />
      <span className="min-w-0 flex-1 space-y-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="truncate text-sm font-medium" dir="auto">
            {member.displayName}
          </span>
          {member.owner ? (
            <StatusPill tone="brand" icon={<CrownIcon aria-hidden />}>
              {t('team.owner')}
            </StatusPill>
          ) : (
            member.role && <StatusPill tone="neutral">{member.role.name}</StatusPill>
          )}
          {member.status !== 'ACTIVE' && (
            <StatusPill tone="danger">{t(`status.${member.status}`)}</StatusPill>
          )}
        </span>
        {!member.owner && (
          <span className="block truncate text-xs text-muted-foreground" dir="auto">
            {assignedShops(member, shops, t)}
          </span>
        )}
        <span className="block text-xs text-muted-foreground">
          {member.lastLoginAt
            ? t('team.lastLogin', { date: formatDate(new Date(member.lastLoginAt), language) })
            : t('team.neverLoggedIn')}
        </span>
      </span>
    </li>
  );
}
