import {
  useAccountsGet,
  useAccountsListTeam,
  useAccountsSubAccountsList,
  type Account,
} from '@droppex/api-client';
import { Button } from '@droppex/ui/components/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@droppex/ui/components/tabs';
import { StoreIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { PageHeader } from '@/shared/components/page-header';
import { DetailSkeleton, EmptyState, ErrorState } from '@/shared/components/states';
import { problemCode } from '@/shared/errors';
import { useBranchLookup } from '@/shared/hooks/use-branches';
import { useUrlState } from '@/shared/hooks/use-url-state';
import { AccountActionsMenu } from './account-actions-menu';
import { AccountDocumentsTab } from './account-documents-tab';
import { AccountInfoTab } from './account-info-tab';
import { AccountPickupTab } from './account-pickup-tab';
import { AccountShopsTab } from './account-shops-tab';
import { AccountTeamTab } from './account-team-tab';
import { AccountStatusPill, OfferPill } from './account-pills';

const TABS = ['info', 'pickup', 'documents', 'shops', 'team'] as const;
type Tab = (typeof TABS)[number];

/** Fiche d'un compte client : informations, adresse de ramassage, pièces légales, boutiques (DS-04 §10). */
export function AccountDetailPage() {
  const { t } = useTranslation('accounts');
  const { id = '' } = useParams();
  const account = useAccountsGet(id);

  if (account.isPending) return <DetailSkeleton />;
  if (account.error) {
    // Hors périmètre = introuvable (DAT §10, décision n° 85)
    const code = problemCode(account.error);
    if (code === 'NOT_FOUND' || code === 'VALIDATION_FAILED') {
      return (
        <EmptyState
          icon={StoreIcon}
          className="mt-6"
          title={t('notFound.title')}
          description={t('notFound.description')}
          action={
            <Button asChild variant="outline">
              <Link to="/accounts">{t('backToList')}</Link>
            </Button>
          }
        />
      );
    }
    return <ErrorState error={account.error} onRetry={() => void account.refetch()} />;
  }
  return <AccountDetail account={account.data} />;
}

function AccountDetail({ account }: { account: Account }) {
  const { t } = useTranslation('accounts');
  const branchOf = useBranchLookup();
  const [{ tab }, setUrl] = useUrlState(['tab'] as const);
  const current: Tab = (TABS as readonly string[]).includes(tab) ? (tab as Tab) : 'info';
  // Même requête que l'onglet « Boutiques » : le compte dans l'intitulé, sans second appel
  const shops = useAccountsSubAccountsList(account.id);
  // Même requête que l'onglet « Équipe » ; les collaborateurs, sans le propriétaire (décision n° 106)
  const team = useAccountsListTeam(account.id);
  const collaborators = team.data?.filter((member) => !member.owner).length ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title={<span className="break-words">{account.businessName}</span>}
        documentTitle={account.businessName}
        description={[account.ownerName, branchOf(account.branchId)?.name]
          .filter(Boolean)
          .join(' · ')}
        badges={
          <>
            <AccountStatusPill status={account.status} />
            <OfferPill offer={account.offer} />
          </>
        }
        actions={<AccountActionsMenu account={account} />}
        inlineActions
        breadcrumbs={[
          { label: t('nav:groups.commercial') },
          { label: t('title'), to: '/accounts' },
          { label: account.businessName },
        ]}
      />

      <Tabs
        value={current}
        onValueChange={(value) => setUrl({ tab: value === 'info' ? null : value })}
      >
        {/* Sous 1024 px (tablette et mobile) : deux lignes de deux onglets, libellés sur deux lignes au besoin (pas de défilement horizontal) */}
        <TabsList className="max-lg:h-auto! max-lg:w-full max-lg:flex-wrap">
          {TABS.map((value) => (
            <TabsTrigger
              key={value}
              value={value}
              className="max-lg:min-h-11 max-lg:basis-[calc(50%-0.25rem)] max-lg:px-2 max-lg:leading-tight max-lg:whitespace-normal"
            >
              {value === 'documents'
                ? t('tabs.documents', { count: account.documents.length })
                : value === 'shops' && shops.data
                  ? t('tabs.shops', { count: shops.data.length })
                  : value === 'team' && collaborators > 0
                    ? t('tabs.team', { count: collaborators })
                    : t(`tabs.${value}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="info" className="mt-4">
          <AccountInfoTab account={account} />
        </TabsContent>
        <TabsContent value="pickup" className="mt-4">
          <AccountPickupTab account={account} />
        </TabsContent>
        <TabsContent value="documents" className="mt-4">
          <AccountDocumentsTab account={account} />
        </TabsContent>
        <TabsContent value="shops" className="mt-4">
          <AccountShopsTab account={account} />
        </TabsContent>
        <TabsContent value="team" className="mt-4">
          <AccountTeamTab account={account} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
