import {
  getSubAccountsListQueryKey,
  subAccountsDelete,
  useSubAccountsList,
  useSubAccountsLogo,
  type SubAccount,
} from '@droppex/api-client';
import { formatDate, type Language } from '@droppex/i18n';
import { Button } from '@droppex/ui/components/button';
import { Skeleton } from '@droppex/ui/components/skeleton';
import { Spinner } from '@droppex/ui/components/spinner';
import { useQueryClient } from '@tanstack/react-query';
import { PencilIcon, PlusIcon, StoreIcon, Trash2Icon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useMe } from '@/shared/auth/use-me';
import { BlobImage } from '@/shared/components/blob-image';
import { ConfirmDialog } from '@/shared/components/confirm-dialog';
import { OfferPill } from '@/shared/components/offer-pill';
import { PageHeader } from '@/shared/components/page-header';
import { EmptyState, ErrorState } from '@/shared/components/states';
import { Forbidden } from '@/shared/permissions/guards';
import { FEATURES, hasLevel } from '@/shared/permissions/permissions';
import { useCan } from '@/shared/permissions/use-can';
import { ProLockedPage } from '@/shared/components/pro-locked-page';
import { ShopDialog } from './shop-dialog';

/**
 * Entrée « Mes boutiques » : l'écran pour qui détient `pro.shops` (équipe Pro), la page
 * verrouillée 🔒 PRO pour un compte Dropship Lite (DS-03 §1.1), le refus sinon (DAT §10).
 */
export function ShopsRoute() {
  const { t } = useTranslation('nav');
  const me = useMe();
  if (hasLevel(me.permissions, FEATURES.shops, 'READ')) return <ShopsPage />;
  if (me.account?.offer === 'LITE') return <ProLockedPage title={t('shops')} />;
  return <Forbidden feature={FEATURES.shops} level="READ" />;
}

/**
 * Boutiques (sous-comptes) du compte Pro Sender (DS-04 §10, décision n° 104) : le gérant les crée,
 * les modifie et les supprime librement, sans validation ; les autres membres les lisent (toutes,
 * ou celles qui leur sont affectées : le serveur filtre, DS-04 §3.1 ligne 9).
 */
export function ShopsPage() {
  const { t } = useTranslation('portal');
  const { t: tNav } = useTranslation('nav');
  const me = useMe();
  const canWrite = useCan(FEATURES.shops, 'WRITE');
  const queryClient = useQueryClient();
  const shops = useSubAccountsList();
  const [editing, setEditing] = useState<SubAccount | null | 'new'>(null);
  const [deleting, setDeleting] = useState<SubAccount | null>(null);
  const reload = () => queryClient.invalidateQueries({ queryKey: getSubAccountsListQueryKey() });

  return (
    <div className="space-y-6">
      <PageHeader
        title={tNav('shops')}
        documentTitle={tNav('shops')}
        description={
          canWrite
            ? t('shops.description', { account: me.account?.businessName ?? '' })
            : t('shops.readOnly')
        }
        badges={me.account && <OfferPill offer={me.account.offer} />}
        actions={
          canWrite && (
            <Button type="button" className="max-md:h-11" onClick={() => setEditing('new')}>
              <PlusIcon aria-hidden />
              {t('shops.add')}
            </Button>
          )
        }
      />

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
          description={canWrite ? t('shops.emptyHelpAdd') : t('shops.emptyHelp')}
          action={
            canWrite && (
              <Button type="button" variant="outline" onClick={() => setEditing('new')}>
                <PlusIcon aria-hidden />
                {t('shops.add')}
              </Button>
            )
          }
        />
      ) : (
        <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-3">
          {shops.data.map((shop) => (
            <ShopCard
              key={shop.id}
              shop={shop}
              canManage={canWrite}
              onEdit={() => setEditing(shop)}
              onDelete={() => setDeleting(shop)}
            />
          ))}
        </ul>
      )}

      <ShopDialog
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
        onReload={() => void reload()}
        onConfirm={async () => {
          if (!deleting) return;
          await subAccountsDelete(deleting.id, { version: deleting.version });
          await reload();
          toast.success(t('shops.deleted'));
        }}
      />
    </div>
  );
}

function ShopCard({
  shop,
  canManage,
  onEdit,
  onDelete,
}: {
  shop: SubAccount;
  canManage: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { t, i18n } = useTranslation('portal');
  const logo = useSubAccountsLogo(shop.id, {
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
