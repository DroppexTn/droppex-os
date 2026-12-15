import { useAccountsGet, type Account } from '@droppex/api-client';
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
import { AccountStatusPill, OfferPill } from './account-pills';

const TABS = ['info', 'pickup', 'documents'] as const;
type Tab = (typeof TABS)[number];

/** Fiche d'un compte client : informations, adresse de ramassage, pièces légales. */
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
        {/* Mobile : trois colonnes égales, libellés sur deux lignes au besoin (pas de défilement horizontal) */}
        <TabsList className="max-md:h-auto! max-md:w-full">
          {TABS.map((value) => (
            <TabsTrigger
              key={value}
              value={value}
              className="max-md:min-h-11 max-md:basis-0 max-md:px-2 max-md:leading-tight max-md:whitespace-normal"
            >
              {value === 'documents'
                ? t('tabs.documents', { count: account.documents.length })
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
      </Tabs>
    </div>
  );
}
