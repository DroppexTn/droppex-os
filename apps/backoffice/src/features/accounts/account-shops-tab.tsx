import {
  accountsSubAccountsDelete,
  getAccountsSubAccountsListQueryKey,
  useAccountsSubAccountsList,
  useAccountsSubAccountsLogo,
  type Account,
  type SubAccount,
} from '@droppex/api-client';
import { formatDate, type Language } from '@droppex/i18n';
import { Alert, AlertDescription, AlertTitle } from '@droppex/ui/components/alert';
import { Button } from '@droppex/ui/components/button';
import { Skeleton } from '@droppex/ui/components/skeleton';
import { Spinner } from '@droppex/ui/components/spinner';
import { useQueryClient } from '@tanstack/react-query';
import { LockIcon, PencilIcon, PlusIcon, StoreIcon, Trash2Icon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { BlobImage } from '@/shared/components/blob-image';
import { ConfirmDialog } from '@/shared/components/confirm-dialog';
import { FormSection } from '@/shared/components/form-section';
import { Hint } from '@/shared/components/hint';
import { EmptyState, ErrorState } from '@/shared/components/states';
import { FEATURES } from '@/shared/permissions/permissions';
import { useCan } from '@/shared/permissions/use-can';
import { ShopDialog } from './shop-dialog';

/**
 * Boutiques (sous-comptes) du compte (DS-04 §10, décision n° 104) : cartes avec logo, nom et date ;
 * ajout, modification et suppression avec `accounts` Édition, seulement si le compte est Pro
 * Sender. Compte Dropship Lite : boutiques gelées, visibles en lecture (décision n° 105).
 */
export function AccountShopsTab({ account }: { account: Account }) {
  const { t } = useTranslation('accounts');
  const canWrite = useCan(FEATURES.accounts, 'WRITE');
  const queryClient = useQueryClient();
  const shops = useAccountsSubAccountsList(account.id);
  const [editing, setEditing] = useState<SubAccount | null | 'new'>(null);
  const [deleting, setDeleting] = useState<SubAccount | null>(null);
  const frozen = account.offer !== 'PRO';
  const canManage = canWrite && !frozen;

  const addButton = (
    <Button
      type="button"
      className="max-md:h-11"
      disabled={frozen}
      aria-disabled={frozen || undefined}
      onClick={() => setEditing('new')}
    >
      {frozen ? <LockIcon aria-hidden /> : <PlusIcon aria-hidden />}
      {t('shops.add')}
    </Button>
  );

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
      <FormSection
        title={t('shops.title')}
        description={t('shops.description')}
        aside={
          canWrite &&
          (frozen ? (
            <Hint label={t('shops.requiresPro')}>
              <span tabIndex={0} className="inline-flex rounded-xl">
                {addButton}
              </span>
            </Hint>
          ) : (
            addButton
          ))
        }
      >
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
            description={canManage ? t('shops.emptyHelpAdd') : t('shops.emptyHelp')}
          />
        ) : (
          <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-3">
            {shops.data.map((shop) => (
              <ShopCard
                key={shop.id}
                account={account}
                shop={shop}
                canManage={canManage}
                onEdit={() => setEditing(shop)}
                onDelete={() => setDeleting(shop)}
              />
            ))}
          </ul>
        )}
      </FormSection>

      <ShopDialog
        account={account}
        shop={editing === 'new' ? null : editing}
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
      />

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        destructive
        icon={Trash2Icon}
        title={t('shops.deleteDialog.title')}
        description={t('shops.deleteDialog.description', { name: deleting?.businessName ?? '' })}
        confirmLabel={t('shops.deleteDialog.confirm')}
        pendingLabel={t('shops.deleteDialog.pending')}
        onReload={() =>
          void queryClient.invalidateQueries({
            queryKey: getAccountsSubAccountsListQueryKey(account.id),
          })
        }
        onConfirm={async () => {
          if (!deleting) return;
          await accountsSubAccountsDelete(account.id, deleting.id, { version: deleting.version });
          await queryClient.invalidateQueries({
            queryKey: getAccountsSubAccountsListQueryKey(account.id),
          });
          toast.success(t('shops.deleted'));
        }}
      />
    </div>
  );
}

function ShopCard({
  account,
  shop,
  canManage,
  onEdit,
  onDelete,
}: {
  account: Account;
  shop: SubAccount;
  canManage: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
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
      {canManage && (
        <span className="flex shrink-0 items-center">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="max-md:size-11"
            aria-label={t('shops.edit', { name: shop.businessName })}
            onClick={onEdit}
          >
            <PencilIcon aria-hidden />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="max-md:size-11"
            aria-label={t('shops.delete', { name: shop.businessName })}
            onClick={onDelete}
          >
            <Trash2Icon aria-hidden />
          </Button>
        </span>
      )}
    </li>
  );
}
