import {
  useAccountsSubAccountsList,
  useAccountsSubAccountsLogo,
  type Account,
  type SubAccount,
} from '@droppex/api-client';
import { formatDate, type Language } from '@droppex/i18n';
import { Alert, AlertDescription, AlertTitle } from '@droppex/ui/components/alert';
import { Skeleton } from '@droppex/ui/components/skeleton';
import { Spinner } from '@droppex/ui/components/spinner';
import { LockIcon, StoreIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BlobImage } from '@/shared/components/blob-image';
import { FormSection } from '@/shared/components/form-section';
import { EmptyState, ErrorState } from '@/shared/components/states';

/**
 * Boutiques (sous-comptes) du compte (DS-04 §10, décision n° 104) : cartes avec logo, nom et date,
 * **en lecture seule** (décision n° 108 : seul le gérant les gère, depuis le portail). Compte
 * Dropship Lite : boutiques gelées (décision n° 105).
 */
export function AccountShopsTab({ account }: { account: Account }) {
  const { t } = useTranslation('accounts');
  const shops = useAccountsSubAccountsList(account.id);
  const frozen = account.offer !== 'PRO';

  return (
    <div className="max-w-4xl space-y-4">
      {frozen && (
        <Alert>
          <LockIcon aria-hidden />
          <AlertTitle>{t('shops.frozen.title')}</AlertTitle>
          <AlertDescription>
            <p>{t('shops.frozen.description')}</p>
          </AlertDescription>
        </Alert>
      )}
      <FormSection title={t('shops.title')} description={t('shops.description')}>
        {shops.isPending ? (
          <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-3" aria-busy>
            {[0, 1, 2].map((i) => (
              <li key={i}>
                <Skeleton className="h-20 rounded-xl" />
              </li>
            ))}
          </ul>
        ) : shops.error ? (
          <ErrorState error={shops.error} onRetry={() => void shops.refetch()} />
        ) : shops.data.length === 0 ? (
          <EmptyState
            icon={StoreIcon}
            title={t('shops.empty')}
            description={t('shops.emptyHelp')}
          />
        ) : (
          <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-3">
            {shops.data.map((shop) => (
              <ShopCard key={shop.id} account={account} shop={shop} />
            ))}
          </ul>
        )}
      </FormSection>
    </div>
  );
}

function ShopCard({ account, shop }: { account: Account; shop: SubAccount }) {
  const { t, i18n } = useTranslation('accounts');
  const logo = useAccountsSubAccountsLogo(account.id, shop.id, {
    query: { enabled: shop.logo !== null, staleTime: Infinity },
  });
  const date = formatDate(new Date(shop.createdAt), i18n.language as Language);
  return (
    <li className="flex items-center gap-3 rounded-xl border bg-card p-3">
      <span className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted">
        {shop.logo && logo.data ? (
          <BlobImage
            blob={logo.data}
            alt={t('shops.logoAlt', { name: shop.businessName })}
            className="size-full object-contain"
          />
        ) : shop.logo && logo.isPending ? (
          <Spinner />
        ) : (
          <StoreIcon className="size-5 text-muted-foreground" aria-hidden />
        )}
      </span>
      <span className="min-w-0 flex-1 space-y-0.5">
        <span className="block truncate text-sm font-medium" dir="auto">
          {shop.businessName}
        </span>
        <span className="block text-xs text-muted-foreground">
          {t('shops.createdOn', { date })}
          {shop.logo === null && <> · {t('shops.noLogo')}</>}
        </span>
      </span>
    </li>
  );
}
