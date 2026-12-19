import {
  useGeoGovernorates,
  useParcelsFormData,
  useParcelsList,
  type ParcelFilters,
  type ParcelListItem,
} from '@droppex/api-client';
import { formatAmount, formatDate, type Language } from '@droppex/i18n';
import { Button } from '@droppex/ui/components/button';
import { Input } from '@droppex/ui/components/input';
import { Tabs, TabsList, TabsTrigger } from '@droppex/ui/components/tabs';
import { keepPreviousData } from '@tanstack/react-query';
import { PackageIcon, PackagePlusIcon, PencilIcon, SearchIcon, Trash2Icon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { useMe } from '@/shared/auth/use-me';
import { DataTable, type DataColumn } from '@/shared/components/data-table';
import { FilterSelect } from '@/shared/components/filter-select';
import { Hint } from '@/shared/components/hint';
import { PageHeader } from '@/shared/components/page-header';
import { EmptyState } from '@/shared/components/states';
import { PaginatedList, TablePagination } from '@/shared/components/table-pagination';
import { formatPhone } from '@/shared/format';
import { useGeoNames } from '@/shared/geo-names';
import { useDebouncedValue } from '@/shared/hooks/use-debounced-value';
import { usePageResult, useUrlPagination } from '@/shared/hooks/use-url-pagination';
import { useUrlState } from '@/shared/hooks/use-url-state';
import { Forbidden } from '@/shared/permissions/guards';
import { FEATURES, hasLevel } from '@/shared/permissions/permissions';
import { useCan } from '@/shared/permissions/use-can';
import { DeleteParcelDialog, type DeletableParcel } from './delete-parcel-dialog';
import { serviceLabel } from '@/shared/parcels';
import { ParcelRef, ParcelSizePill, ParcelStatePill } from './parcels-common';

const ANY = 'all';
const FILTERS = [
  'tab',
  'q',
  'governorateId',
  'subAccountId',
  'from',
  'to',
  'page',
  'pageSize',
] as const;

/** Entrée « Gestion des colis » : l'écran avec `parcels` Lecture, le refus sinon (DAT §10). */
export function ParcelsRoute() {
  const me = useMe();
  if (hasLevel(me.permissions, FEATURES.parcels, 'READ')) return <ParcelsPage />;
  return <Forbidden feature={FEATURES.parcels} level="READ" />;
}

/**
 * Gestion des colis (DS-03 §5) : onglet « Colis créés » (brouillons EXCR, modifiables et
 * supprimables) et « Colis actifs » (dans le réseau ; vide jusqu'au lot 2 Pick-up). Filtres dans
 * l'adresse, pages numérotées (décision n° 96). Un membre affecté ne voit que ses boutiques
 * (le serveur filtre, DS-04 §3.1 ligne 9).
 */
export function ParcelsPage() {
  const { t, i18n } = useTranslation('portal');
  const { t: tNav } = useTranslation('nav');
  const me = useMe();
  const navigate = useNavigate();
  const lang = i18n.language as Language;
  const canWrite = useCan(FEATURES.parcels, 'WRITE');
  const [filters, setFilters] = useUrlState(FILTERS);
  const [search, setSearch] = useState(filters.q);
  const q = useDebouncedValue(search.trim(), 300);
  const [deleting, setDeleting] = useState<DeletableParcel | null>(null);

  // La recherche saisie passe dans l'adresse une fois la frappe terminée
  const lastQ = useRef(q);
  useEffect(() => {
    if (q === lastQ.current) return;
    lastQ.current = q;
    setFilters({ q, page: null });
  }, [q, setFilters]);

  const tab = filters.tab === 'ACTIVE' ? 'ACTIVE' : 'EXCR';
  const pagination = useUrlPagination(filters, setFilters);
  const params: ParcelFilters = {
    tab,
    page: pagination.page,
    pageSize: pagination.pageSize,
    ...(filters.q.length > 0 && { q: filters.q }),
    ...(filters.governorateId && { governorateId: filters.governorateId }),
    ...(filters.subAccountId && { subAccountId: filters.subAccountId }),
    ...(filters.from && { from: filters.from }),
    ...(filters.to && { to: filters.to }),
  };
  // Une recherche ou un filtre actif change l'état vide : « aucun résultat », jamais « créez votre premier colis »
  const filtering = Boolean(
    filters.q || filters.governorateId || filters.subAccountId || filters.from || filters.to,
  );
  const clearFilters = () => {
    setSearch('');
    setFilters({
      q: null,
      governorateId: null,
      subAccountId: null,
      from: null,
      to: null,
      page: null,
    });
  };
  const parcels = useParcelsList(params, { query: { placeholderData: keepPreviousData } });
  const result = usePageResult(pagination, parcels);
  const items = parcels.data?.items ?? [];

  // Noms des boutiques (Pro) et listes du formulaire, partagés avec la création
  const formData = useParcelsFormData();
  const shopName = new Map((formData.data?.subAccounts ?? []).map((s) => [s.id, s.businessName]));
  const geo = useGeoNames(items.map((p) => p.governorateId));
  const governorates = useGeoGovernorates({ query: { staleTime: 10 * 60_000 } }).data ?? [];
  const isPro = me.account?.offer === 'PRO';

  const columns: DataColumn<ParcelListItem>[] = [
    { id: 'ref', header: t('parcels.columns.ref'), cell: (p) => <ParcelRef value={p.ref} /> },
    ...(tab === 'ACTIVE'
      ? [
          {
            id: 'state',
            header: t('parcels.columns.state'),
            cell: (p: ParcelListItem) => <ParcelStatePill state={p.state} />,
          },
        ]
      : []),
    { id: 'recipient', header: t('parcels.columns.recipient'), cell: (p) => p.recipientName },
    {
      id: 'phone',
      header: t('parcels.columns.phone'),
      cell: (p) => <span dir="ltr">{formatPhone(p.phone1)}</span>,
      hideBelow: 'xl',
    },
    {
      id: 'delegation',
      header: t('parcels.columns.delegation'),
      cell: (p) => geo.delegationName(p.delegationId),
    },
    {
      id: 'cod',
      header: t('parcels.columns.cod'),
      cell: (p) => <span className="tabular-nums">{formatAmount(p.codMillimes, lang)}</span>,
      className: 'text-end',
    },
    {
      id: 'size',
      header: t('parcels.columns.size'),
      cell: (p) => <ParcelSizePill size={p.size} />,
      hideBelow: 'xl',
    },
    {
      id: 'service',
      header: t('parcels.columns.service'),
      cell: (p) => serviceLabel((key) => t(key), p.service),
      hideBelow: 'xl',
    },
    ...(isPro
      ? [
          {
            id: 'shop',
            header: t('parcels.columns.shop'),
            cell: (p: ParcelListItem) =>
              p.subAccountId ? (shopName.get(p.subAccountId) ?? '') : '—',
            hideBelow: 'xl' as const,
          },
        ]
      : []),
    {
      id: 'createdAt',
      header: t('parcels.columns.createdAt'),
      cell: (p) => formatDate(new Date(p.createdAt), lang),
      hideBelow: 'lg',
    },
    ...(tab === 'EXCR' && canWrite
      ? [
          {
            id: 'actions',
            header: <span className="sr-only">{t('parcels.columns.actions')}</span>,
            cell: (p: ParcelListItem) => <RowActions parcel={p} onDelete={setDeleting} />,
            className: 'w-24 text-end',
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={tNav('parcels')}
        documentTitle={tNav('parcels')}
        description={t('parcels.description')}
        actions={
          canWrite && (
            <Button asChild className="max-md:h-11">
              <Link to="/parcels/new">
                <PackagePlusIcon aria-hidden />
                {t('parcels.createButton')}
              </Link>
            </Button>
          )
        }
      />

      <Tabs
        value={tab}
        onValueChange={(next) => setFilters({ tab: next === 'EXCR' ? null : next, page: null })}
      >
        <TabsList className="max-sm:w-full">
          <TabsTrigger value="EXCR" className="max-sm:flex-1">
            {t('parcels.tabs.created')}
          </TabsTrigger>
          <TabsTrigger value="ACTIVE" className="max-sm:flex-1">
            {t('parcels.tabs.active')}
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative min-w-0 flex-1 sm:max-w-sm">
          <SearchIcon
            className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('parcels.searchPlaceholder')}
            aria-label={t('parcels.searchLabel')}
            className="ps-9"
          />
        </div>
        <FilterSelect
          label={t('parcels.filters.governorate')}
          value={filters.governorateId || ANY}
          onChange={(value) =>
            setFilters({ governorateId: value === ANY ? null : value, page: null })
          }
          options={[
            { value: ANY, label: t('parcels.filters.allGovernorates') },
            ...governorates.map((g) => ({ value: g.id, label: g.name })),
          ]}
        />
        {isPro && (formData.data?.subAccounts.length ?? 0) > 0 && (
          <FilterSelect
            label={t('parcels.filters.shop')}
            value={filters.subAccountId || ANY}
            onChange={(value) =>
              setFilters({ subAccountId: value === ANY ? null : value, page: null })
            }
            options={[
              { value: ANY, label: t('parcels.filters.allShops') },
              ...(formData.data?.subAccounts ?? []).map((s) => ({
                value: s.id,
                label: s.businessName,
              })),
            ]}
          />
        )}
        <DateFilter
          label={t('parcels.filters.from')}
          value={filters.from}
          onChange={(value) => setFilters({ from: value || null, page: null })}
        />
        <DateFilter
          label={t('parcels.filters.to')}
          value={filters.to}
          onChange={(value) => setFilters({ to: value || null, page: null })}
        />
      </div>

      <PaginatedList listRef={pagination.listRef} label={t('parcels.listLabel')} busy={result.busy}>
        <DataTable
          caption={t('parcels.listLabel')}
          columns={columns}
          data={items}
          rowKey={(p) => p.id}
          isLoading={parcels.isPending || result.settling}
          error={parcels.error}
          onRetry={() => void parcels.refetch()}
          empty={
            filtering ? (
              <EmptyState
                icon={SearchIcon}
                title={t('parcels.emptySearch')}
                description={t('parcels.emptySearchHelp')}
                action={
                  <Button variant="outline" onClick={clearFilters}>
                    {t('parcels.clearFilters')}
                  </Button>
                }
              />
            ) : tab === 'ACTIVE' ? (
              <EmptyState
                icon={PackageIcon}
                title={t('parcels.emptyActive')}
                description={t('parcels.emptyActiveHelp')}
              />
            ) : (
              <EmptyState
                icon={PackageIcon}
                title={t('parcels.empty')}
                description={canWrite ? t('parcels.emptyHelpCreate') : t('parcels.emptyHelp')}
                action={
                  canWrite && (
                    <Button asChild>
                      <Link to="/parcels/new">
                        <PackagePlusIcon aria-hidden />
                        {t('parcels.createButton')}
                      </Link>
                    </Button>
                  )
                }
              />
            )
          }
          rowHref={(p) => `/parcels/${p.ref}`}
          rowLabel={(p) => t('parcels.openRow', { ref: p.ref, name: p.recipientName })}
          mobileCard={(p) => (
            <ParcelCard
              parcel={p}
              lang={lang}
              delegationName={geo.delegationName(p.delegationId)}
              shopName={p.subAccountId ? shopName.get(p.subAccountId) : undefined}
              showActions={tab === 'EXCR' && canWrite}
              onOpen={() => void navigate(`/parcels/${p.ref}`)}
              onDelete={setDeleting}
            />
          )}
          footer={
            <TablePagination
              page={result.page}
              pageSize={pagination.pageSize}
              total={result.total}
              onPageChange={pagination.goToPage}
              onPageSizeChange={pagination.changePageSize}
              itemLabel={(count) => t('parcels.pagination.items', { count })}
            />
          }
        />
      </PaginatedList>

      <DeleteParcelDialog parcel={deleting} onOpenChange={(open) => !open && setDeleting(null)} />
    </div>
  );
}

/** Filtre de date (du / au) : champ natif, vide = sans borne */
function DateFilter({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Input
      type="date"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      aria-label={label}
      className="w-full sm:w-40"
    />
  );
}

/** Boutons « Modifier / Supprimer » d'un brouillon, qui nomment leur colis (guide UI/UX) */
function RowActions({
  parcel,
  onDelete,
}: {
  parcel: ParcelListItem;
  onDelete: (parcel: DeletableParcel) => void;
}) {
  const { t } = useTranslation('portal');
  return (
    <span className="inline-flex items-center gap-1">
      <Hint label={t('parcels.editAction', { ref: parcel.ref })}>
        <Button asChild variant="ghost" size="icon" className="size-9">
          <Link
            to={`/parcels/${parcel.ref}/edit`}
            aria-label={t('parcels.editAction', { ref: parcel.ref })}
          >
            <PencilIcon aria-hidden />
          </Link>
        </Button>
      </Hint>
      <Hint label={t('parcels.deleteAction', { ref: parcel.ref })}>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-9 text-destructive hover:text-destructive"
          aria-label={t('parcels.deleteAction', { ref: parcel.ref })}
          onClick={() =>
            onDelete({
              ref: parcel.ref,
              recipientName: parcel.recipientName,
              version: parcel.version,
            })
          }
        >
          <Trash2Icon aria-hidden />
        </Button>
      </Hint>
    </span>
  );
}

/** Carte d'un colis sous 1024 px (guide UI/UX §5.2) */
function ParcelCard({
  parcel,
  lang,
  delegationName,
  shopName,
  showActions,
  onOpen,
  onDelete,
}: {
  parcel: ParcelListItem;
  lang: Language;
  delegationName: string;
  shopName?: string;
  showActions: boolean;
  onOpen: () => void;
  onDelete: (parcel: DeletableParcel) => void;
}) {
  const { t } = useTranslation('portal');
  return (
    <div className="rounded-2xl border bg-card p-4 shadow-xs">
      <div className="flex items-start justify-between gap-3">
        <button
          type="button"
          onClick={onOpen}
          className="min-w-0 flex-1 rounded-lg text-start focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          aria-label={t('parcels.openRow', { ref: parcel.ref, name: parcel.recipientName })}
        >
          <div className="flex flex-wrap items-center gap-2">
            <ParcelRef value={parcel.ref} />
            <ParcelStatePill state={parcel.state} />
            <ParcelSizePill size={parcel.size} />
          </div>
          <p className="mt-1 truncate text-sm font-medium">{parcel.recipientName}</p>
          <p className="truncate text-xs text-muted-foreground">
            <span dir="ltr">{formatPhone(parcel.phone1)}</span>
            {delegationName && <> · {delegationName}</>}
            {shopName && <> · {shopName}</>}
          </p>
        </button>
        <div className="text-end">
          <p className="text-sm font-semibold tabular-nums">
            {formatAmount(parcel.codMillimes, lang)}
          </p>
          <p className="text-xs text-muted-foreground">
            {formatDate(new Date(parcel.createdAt), lang)}
          </p>
        </div>
      </div>
      {showActions && (
        <div className="mt-3 flex items-center justify-end gap-2 border-t pt-3">
          <Button asChild variant="outline" size="sm" className="h-11">
            <Link to={`/parcels/${parcel.ref}/edit`}>
              <PencilIcon aria-hidden />
              {t('parcels.editAction', { ref: parcel.ref })}
            </Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-11 text-destructive hover:text-destructive"
            onClick={() =>
              onDelete({
                ref: parcel.ref,
                recipientName: parcel.recipientName,
                version: parcel.version,
              })
            }
          >
            <Trash2Icon aria-hidden />
            {t('parcels.deleteAction', { ref: parcel.ref })}
          </Button>
        </div>
      )}
    </div>
  );
}
