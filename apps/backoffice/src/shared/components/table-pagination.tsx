import { Label } from '@droppex/ui/components/label';
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
} from '@droppex/ui/components/pagination';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@droppex/ui/components/select';
import {
  ChevronFirstIcon,
  ChevronLastIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  type LucideIcon,
} from 'lucide-react';
import { useId, type ReactNode, type Ref } from 'react';
import { cn } from '@droppex/ui/lib/utils';
import { useTranslation } from 'react-i18next';
import { Hint } from '@/shared/components/hint';
import { PAGE_SIZES, pageWindow } from '@/shared/pagination';

interface TablePaginationProps {
  /** Page affichée, à partir de 1 */
  page: number;
  pageSize: number;
  /** Nombre total de lignes (réponse `total` de l'API) */
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  /** Nom des lignes accordé au nombre : `t('accounts:pagination.items', { count })` */
  itemLabel: (count: number) => string;
  pageSizes?: readonly number[];
}

/**
 * Pied de liste paginée (décision n° 96, d'après shadcn-studio « pagination-15 ») : lignes par
 * page, « 1–25 sur 512 comptes » et pages numérotées avec première, précédente, suivante, dernière.
 * Sous 640 px, les numéros laissent place à « 3 / 21 ». Rien quand la liste est vide.
 */
export function TablePagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  itemLabel,
  pageSizes = PAGE_SIZES,
}: TablePaginationProps) {
  const { t, i18n } = useTranslation('ui');
  const id = useId();
  if (total <= 0) return null;

  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(page, 1), pageCount);
  const number = new Intl.NumberFormat(i18n.language);
  const from = (current - 1) * pageSize + 1;
  const to = Math.min(current * pageSize, total);
  const isFirst = current <= 1;
  const isLast = current >= pageCount;

  return (
    <div className="flex w-full flex-wrap items-center justify-between gap-x-6 gap-y-3 max-sm:flex-col-reverse max-sm:items-stretch">
      <div className="flex shrink-0 items-center gap-3 max-sm:justify-center">
        <Label htmlFor={id} className="font-normal whitespace-nowrap text-muted-foreground">
          {t('pagination.rowsPerPage')}
        </Label>
        <Select value={String(pageSize)} onValueChange={(value) => onPageSizeChange(Number(value))}>
          <SelectTrigger id={id} className="w-20 cursor-pointer max-md:h-11">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {pageSizes.map((size) => (
              <SelectItem key={size} value={String(size)} className="cursor-pointer">
                {number.format(size)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <p
        className="grow text-sm whitespace-nowrap text-muted-foreground sm:text-end max-sm:text-center"
        aria-live="polite"
      >
        {t('pagination.range', {
          from: number.format(from),
          to: number.format(to),
          total: number.format(total),
          items: itemLabel(total),
        })}
      </p>

      {pageCount > 1 && (
        <Pagination
          aria-label={t('pagination.label')}
          className="w-fit max-sm:mx-auto sm:ms-auto sm:me-0"
        >
          <PaginationContent>
            <StepButton
              icon={ChevronFirstIcon}
              label={t('pagination.first')}
              disabled={isFirst}
              onClick={() => onPageChange(1)}
            />
            <StepButton
              icon={ChevronLeftIcon}
              label={t('pagination.previous')}
              disabled={isFirst}
              onClick={() => onPageChange(current - 1)}
            />

            {pageWindow(current, pageCount).map((item) =>
              item.type === 'page' ? (
                <PaginationItem key={item.page} className="max-sm:hidden">
                  <PaginationLink
                    asChild
                    isActive={item.page === current}
                    className="tabular-nums max-md:size-11"
                  >
                    <button
                      type="button"
                      aria-label={t('pagination.goTo', { page: item.page })}
                      onClick={() => item.page !== current && onPageChange(item.page)}
                    >
                      {number.format(item.page)}
                    </button>
                  </PaginationLink>
                </PaginationItem>
              ) : (
                <PaginationItem key={`ellipsis-${item.key}`} className="max-sm:hidden">
                  <Hint label={t('pagination.morePages', { count: item.hidden })}>
                    <span
                      tabIndex={0}
                      className="inline-flex rounded-lg text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      <PaginationEllipsis
                        label={t('pagination.morePages', { count: item.hidden })}
                      />
                    </span>
                  </Hint>
                </PaginationItem>
              ),
            )}

            {/* Téléphone : « 3 / 21 » à la place des numéros */}
            <PaginationItem className="px-2 text-sm whitespace-nowrap tabular-nums sm:hidden">
              <span aria-hidden>
                {number.format(current)} / {number.format(pageCount)}
              </span>
              <span className="sr-only">
                {t('pagination.page', { page: current, count: pageCount })}
              </span>
            </PaginationItem>

            <StepButton
              icon={ChevronRightIcon}
              label={t('pagination.next')}
              disabled={isLast}
              onClick={() => onPageChange(current + 1)}
            />
            <StepButton
              icon={ChevronLastIcon}
              label={t('pagination.last')}
              disabled={isLast}
              onClick={() => onPageChange(pageCount)}
            />
          </PaginationContent>
        </Pagination>
      )}
    </div>
  );
}

/** Bouton icône seule : nom accessible et infobulle portent le même libellé */
function StepButton({
  icon: Icon,
  label,
  disabled,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  const button = (
    <PaginationLink asChild className="max-md:size-11">
      <button type="button" aria-label={label} disabled={disabled} onClick={onClick}>
        <Icon className="size-4 rtl:rotate-180" aria-hidden />
      </button>
    </PaginationLink>
  );
  // Un bouton désactivé ne reçoit ni survol ni focus : pas d'infobulle
  return <PaginationItem>{disabled ? button : <Hint label={label}>{button}</Hint>}</PaginationItem>;
}

/**
 * Zone d'une liste paginée : cible du défilement et du focus après un changement de page
 * (`listRef` de `useUrlPagination`), estompée pendant le chargement de la page suivante.
 */
export function PaginatedList({
  listRef,
  label,
  busy,
  children,
}: {
  listRef: Ref<HTMLDivElement>;
  /** Nom de la zone pour les lecteurs d'écran (légende de la liste) */
  label: string;
  busy: boolean;
  children: ReactNode;
}) {
  return (
    <div
      ref={listRef}
      tabIndex={-1}
      aria-label={label}
      aria-busy={busy || undefined}
      className={cn(
        'scroll-mt-20 rounded-2xl transition-opacity duration-150 focus:outline-none',
        busy && 'opacity-60',
      )}
    >
      {children}
    </div>
  );
}
