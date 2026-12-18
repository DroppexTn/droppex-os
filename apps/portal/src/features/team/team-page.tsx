import {
  useSubAccountsList,
  useTeamList,
  type SubAccount,
  type TeamMember,
} from '@droppex/api-client';
import { formatDate, type Language } from '@droppex/i18n';
import { Alert, AlertDescription, AlertTitle } from '@droppex/ui/components/alert';
import { Button } from '@droppex/ui/components/button';
import { Skeleton } from '@droppex/ui/components/skeleton';
import { ChevronRightIcon, LockIcon, UserPlusIcon, UsersRoundIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useMe } from '@/shared/auth/use-me';
import { OfferPill } from '@/shared/components/offer-pill';
import { PageHeader } from '@/shared/components/page-header';
import { EmptyState, ErrorState } from '@/shared/components/states';
import { UserAvatar } from '@/shared/components/user-avatar';
import { Forbidden } from '@/shared/permissions/guards';
import { FEATURES, hasLevel } from '@/shared/permissions/permissions';
import { useCan } from '@/shared/permissions/use-can';
import { ProLockedPage } from '@/shared/components/pro-locked-page';
import { assignedShopsLabel } from './team-common';
import { MemberStatusPill, ProfilePill } from './team-widgets';

/**
 * Entrée « Mon équipe » : l'écran pour qui détient `pro.team` (le gérant Pro, DS-04 §3), la page
 * verrouillée 🔒 PRO pour un compte Dropship Lite sans ce droit (DS-03 §9.2), le refus sinon.
 */
export function TeamRoute() {
  const { t } = useTranslation('nav');
  const me = useMe();
  if (hasLevel(me.permissions, FEATURES.team, 'READ')) return <TeamPage />;
  if (me.account?.offer === 'LITE') return <ProLockedPage title={t('team')} />;
  return <Forbidden feature={FEATURES.team} level="READ" />;
}

/**
 * Le gérant d'un compte Pro Sender gère seul son équipe (décision n° 106 ; DS-04 §3, §3.1) :
 * un profil livré par collaborateur, affectation aux boutiques (ligne 9). Un compte repassé en
 * Lite garde son équipe mais sa gestion est gelée (décision n° 107).
 */
export function TeamPage() {
  const { t } = useTranslation('portal');
  const { t: tNav } = useTranslation('nav');
  const me = useMe();
  const frozen = me.account?.offer !== 'PRO';
  const canManage = useCan(FEATURES.team, 'APPROVE') && !frozen;
  const members = useTeamList();
  // Noms des boutiques affectées (le gérant lit toutes les boutiques du compte)
  const shops = useSubAccountsList({ query: { staleTime: 60_000 } });

  return (
    <div className="space-y-6">
      <PageHeader
        title={tNav('team')}
        documentTitle={tNav('team')}
        description={t('team.description', { account: me.account?.businessName ?? '' })}
        badges={me.account && <OfferPill offer={me.account.offer} />}
        actions={
          canManage && (
            <Button asChild className="max-md:h-11">
              <Link to="/team/new">
                <UserPlusIcon aria-hidden />
                {t('team.add')}
              </Link>
            </Button>
          )
        }
      />

      {frozen && (
        <Alert>
          <LockIcon aria-hidden />
          <AlertTitle>{t('team.frozen.title')}</AlertTitle>
          <AlertDescription>{t('team.frozen.description')}</AlertDescription>
        </Alert>
      )}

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
      ) : members.data.every((member) => member.owner) ? (
        <>
          <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-3">
            {members.data.map((member) => (
              <MemberCard key={member.id} member={member} shops={shops.data} />
            ))}
          </ul>
          <EmptyState
            icon={UsersRoundIcon}
            title={t('team.empty')}
            description={canManage ? t('team.emptyHelpAdd') : t('team.emptyHelp')}
            action={
              canManage && (
                <Button asChild variant="outline">
                  <Link to="/team/new">
                    <UserPlusIcon aria-hidden />
                    {t('team.add')}
                  </Link>
                </Button>
              )
            }
          />
        </>
      ) : (
        <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-3">
          {members.data.map((member) => (
            <MemberCard key={member.id} member={member} shops={shops.data} />
          ))}
        </ul>
      )}
    </div>
  );
}

function MemberCard({
  member,
  shops,
}: {
  member: TeamMember;
  shops: readonly SubAccount[] | undefined;
}) {
  const { t, i18n } = useTranslation('portal');
  const language = i18n.language as Language;
  const lastLogin = member.lastLoginAt
    ? t('team.lastLogin', { date: formatDate(new Date(member.lastLoginAt), language) })
    : t('team.neverLoggedIn');
  const body = (
    <>
      <UserAvatar name={member.displayName} size="md" />
      <span className="min-w-0 flex-1 space-y-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="truncate text-sm font-medium" dir="auto">
            {member.displayName}
          </span>
          <ProfilePill member={member} />
          {member.status !== 'ACTIVE' && <MemberStatusPill status={member.status} />}
        </span>
        {!member.owner && (
          <span className="block truncate text-xs text-muted-foreground" dir="auto">
            {assignedShopsLabel(member, shops, t)}
          </span>
        )}
        <span className="block text-xs text-muted-foreground">
          {member.owner ? t('team.ownerHelp') : lastLogin}
        </span>
      </span>
    </>
  );
  const cardClass = 'flex items-center gap-3 rounded-xl border bg-card p-3';
  if (member.owner) {
    return <li className={cardClass}>{body}</li>;
  }
  return (
    <li>
      <Link
        to={`/team/${member.id}`}
        aria-label={t('team.open', { name: member.displayName })}
        className={`${cardClass} transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none`}
      >
        {body}
        <ChevronRightIcon
          className="size-4 shrink-0 text-muted-foreground rtl:rotate-180"
          aria-hidden
        />
      </Link>
    </li>
  );
}
