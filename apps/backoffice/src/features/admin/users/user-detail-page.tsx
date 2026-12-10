import { useAdminUsersGet, type AdminUser } from '@droppex/api-client';
import { Alert, AlertDescription, AlertTitle } from '@droppex/ui/components/alert';
import { Button } from '@droppex/ui/components/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@droppex/ui/components/tabs';
import { InfoIcon, UserXIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { useMe } from '@/shared/auth/use-me';
import { PageHeader } from '@/shared/components/page-header';
import { DetailSkeleton, EmptyState, ErrorState } from '@/shared/components/states';
import { problemCode } from '@/shared/errors';
import { UserAvatar } from '@/shared/components/user-avatar';
import { useUrlState } from '@/shared/hooks/use-url-state';
import { isSelf } from './access-rules';
import { UserAccessTab } from './user-access-tab';
import { UserActionsMenu } from './user-actions-menu';
import { UserStatusPill } from './user-pills';
import { UserProfileTab } from './user-profile-tab';
import { UserSecurityTab } from './user-security-tab';

const TABS = ['profile', 'access', 'security'] as const;
type Tab = (typeof TABS)[number];

/** Fiche d'un compte : profil, rôles et périmètre, sécurité (décision n° 50). */
export function UserDetailPage() {
  const { t } = useTranslation('access');
  const { id = '' } = useParams();
  const user = useAdminUsersGet(id);

  if (user.isPending) return <DetailSkeleton />;
  if (user.error) {
    // Hors périmètre = introuvable (DAT §10)
    if (
      problemCode(user.error) === 'NOT_FOUND' ||
      problemCode(user.error) === 'VALIDATION_FAILED'
    ) {
      return (
        <EmptyState
          icon={UserXIcon}
          className="mt-6"
          title={t('users.notFound.title')}
          description={t('users.notFound.description')}
          action={
            <Button asChild variant="outline">
              <Link to="/admin/users">{t('users.backToList')}</Link>
            </Button>
          }
        />
      );
    }
    return <ErrorState error={user.error} onRetry={() => void user.refetch()} />;
  }
  return <UserDetail user={user.data} />;
}

function UserDetail({ user }: { user: AdminUser }) {
  const { t } = useTranslation('access');
  const me = useMe();
  const self = isSelf(me, user.id);
  const [{ tab }, setUrl] = useUrlState(['tab'] as const);
  const current: Tab = (TABS as readonly string[]).includes(tab) ? (tab as Tab) : 'profile';

  return (
    <div className="space-y-6">
      <PageHeader
        title={
          <span className="flex min-w-0 items-center gap-3">
            <UserAvatar name={user.displayName} driver={user.audience === 'DRIVER'} size="md" />
            <span className="relative min-w-0 break-words">
              {user.displayName}
              {/* Type montré par la pastille camion de l'avatar ; dit ici aux lecteurs d'écran */}
              <span className="sr-only"> ({t(`audience.${user.audience}`)})</span>
            </span>
          </span>
        }
        documentTitle={user.displayName}
        badges={<UserStatusPill status={user.status} />}
        actions={self ? undefined : <UserActionsMenu user={user} />}
        inlineActions
        breadcrumbs={[
          { label: t('nav:groups.access') },
          { label: t('users.title'), to: '/admin/users' },
          { label: user.displayName },
        ]}
      />

      {self && (
        <Alert>
          <InfoIcon aria-hidden />
          <AlertTitle>{t('users.self.title')}</AlertTitle>
          <AlertDescription>
            <p>
              {t('users.self.description')}{' '}
              <Link
                to="/account"
                className="font-medium text-brand-700 underline-offset-4 hover:underline dark:text-brand-300"
              >
                {t('nav:account')}
              </Link>
            </p>
          </AlertDescription>
        </Alert>
      )}

      <Tabs
        value={current}
        onValueChange={(value) => setUrl({ tab: value === 'profile' ? null : value })}
      >
        <TabsList className="max-md:h-12!">
          {TABS.map((value) => (
            <TabsTrigger key={value} value={value}>
              {t(`users.tabs.${value}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="profile" className="mt-4">
          <UserProfileTab user={user} self={self} />
        </TabsContent>
        <TabsContent value="access" className="mt-4">
          <UserAccessTab user={user} self={self} />
        </TabsContent>
        <TabsContent value="security" className="mt-4">
          <UserSecurityTab user={user} self={self} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
