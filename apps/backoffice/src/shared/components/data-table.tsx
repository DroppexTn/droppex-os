import { Skeleton } from '@droppex/ui/components/skeleton';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@droppex/ui/components/table';
import { cn } from '@droppex/ui/lib/utils';
import { createColumnHelper, tableFeatures, useTable, type RowData } from '@tanstack/react-table';
import { useMemo, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { ErrorState } from './states';

/** Colonne d'affichage : le tri, le filtre et la pagination sont faits par le serveur (DAT §13). */
export interface DataColumn<T> {
  id: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  /** Classes de la cellule et de l'en-tête (alignement, largeur) */
  className?: string;
  /** Cachée sous ce point de rupture (le tableau ne s'affiche qu'à partir de `lg` avec des cartes) */
  hideBelow?: 'sm' | 'md' | 'lg' | 'xl';
}

const HIDE: Record<NonNullable<DataColumn<unknown>['hideBelow']>, string> = {
  sm: 'hidden sm:table-cell',
  md: 'hidden md:table-cell',
  lg: 'hidden lg:table-cell',
  xl: 'hidden xl:table-cell',
};

const features = tableFeatures({});

interface DataTableProps<T extends RowData> {
  /** Légende pour les lecteurs d'écran (guide UI/UX §6.5) */
  caption: string;
  columns: DataColumn<T>[];
  data: T[] | undefined;
  rowKey: (row: T) => string;
  isLoading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  /** État vide (liste vide ou aucun résultat pour les filtres) */
  empty: ReactNode;
  /** Ligne grisée (ex. élément archivé) */
  muted?: (row: T) => boolean;
  /**
   * Carte d'une ligne sous 1024 px (guide §5.2 : cartes empilées sur mobile ; aussi sur tablette,
   * où la barre latérale laisse moins de 770 px au tableau)
   */
  mobileCard?: (row: T) => ReactNode;
  /** Fiche ouverte par un clic n'importe où sur la ligne */
  rowHref?: (row: T) => string;
  /**
   * Nom accessible de la ligne (ex. « Ouvrir le compte de Amine ») : la ligne devient alors le seul
   * accès à la fiche, focalisable au clavier (Tab, puis Entrée ou Espace). Sans lui, le clavier
   * passe par un lien placé dans la ligne.
   */
  rowLabel?: (row: T) => string;
  footer?: ReactNode;
}

/** Éléments de la ligne qui gardent leur propre clic (liens, boutons, infobulles focalisables…) */
const OWN_CLICK = 'a, button, input, select, textarea, label, [role="button"], [tabindex]';

/**
 * Tableau du guide UI/UX §6.5 : en-tête collant, légende, squelette de 5 lignes, états vide et
 * erreur avec « Réessayer », cartes empilées sur mobile.
 */
export function DataTable<T extends RowData>({
  caption,
  columns,
  data,
  rowKey,
  isLoading,
  error,
  onRetry,
  empty,
  muted,
  mobileCard,
  rowHref,
  rowLabel,
  footer,
}: DataTableProps<T>) {
  const navigate = useNavigate();
  const openRow = (event: MouseEvent<HTMLTableRowElement>, href: string) => {
    const own = (event.target as HTMLElement).closest(OWN_CLICK);
    if (own && own !== event.currentTarget) return;
    // Pas de navigation quand on sélectionne du texte (copier un e-mail)
    if (window.getSelection()?.toString()) return;
    if (event.ctrlKey || event.metaKey || event.button === 1) {
      window.open(href, '_blank', 'noopener');
      return;
    }
    if (event.button === 0) void navigate(href);
  };
  const openRowByKey = (event: KeyboardEvent<HTMLTableRowElement>, href: string) => {
    if (event.target !== event.currentTarget) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    void navigate(href);
  };
  const tableColumns = useMemo(() => {
    const helper = createColumnHelper<typeof features, T>();
    return columns.map((column) =>
      helper.display({
        id: column.id,
        header: () => column.header,
        cell: (context) => column.cell(context.row.original),
      }),
    );
  }, [columns]);
  const rows = useMemo(() => data ?? [], [data]);
  const table = useTable({ features, columns: tableColumns, data: rows, getRowId: rowKey });
  const byId = useMemo(() => new Map(columns.map((c) => [c.id, c])), [columns]);
  const classOf = (id: string) => {
    const column = byId.get(id);
    return cn(column?.className, column?.hideBelow && HIDE[column.hideBelow]);
  };

  if (error && !data) return <ErrorState error={error} onRetry={onRetry} />;
  if (!isLoading && rows.length === 0) return <>{empty}</>;

  return (
    <div className="space-y-3">
      {mobileCard && (
        <ul className="space-y-3 lg:hidden" aria-label={caption}>
          {isLoading
            ? Array.from({ length: 3 }, (_, index) => (
                <li key={index}>
                  <Skeleton className="h-24 w-full rounded-2xl" />
                </li>
              ))
            : rows.map((row) => <li key={rowKey(row)}>{mobileCard(row)}</li>)}
        </ul>
      )}
      <div
        className={cn(
          'overflow-hidden rounded-2xl border bg-card shadow-xs',
          mobileCard && 'hidden lg:block',
        )}
      >
        <Table>
          <TableCaption className="sr-only">{caption}</TableCaption>
          {/* En-tête non collant : il défile avec la page */}
          <TableHeader>
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id} className="hover:bg-transparent">
                {group.headers.map((header) => (
                  <TableHead
                    key={header.id}
                    scope="col"
                    // Les en-têtes longs passent à la ligne : le tableau
                    // tient dans son cadre dès 1024 px
                    className={cn('whitespace-normal', classOf(header.column.id))}
                  >
                    {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody aria-busy={isLoading || undefined}>
            {isLoading
              ? Array.from({ length: 5 }, (_, index) => (
                  <TableRow key={index} className="hover:bg-transparent">
                    {columns.map((column) => (
                      <TableCell key={column.id} className={classOf(column.id)}>
                        <Skeleton className="h-4 w-full max-w-40" />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              : table.getRowModel().rows.map((row) => (
                  <TableRow
                    key={row.id}
                    className={cn(
                      muted?.(row.original) && 'text-muted-foreground',
                      // Ligne cliquable : surlignée en orange très clair au survol (plus net que le gris des autres)
                      rowHref &&
                        'group/row cursor-pointer hover:bg-brand-50 dark:hover:bg-brand-500/10',
                      rowLabel &&
                        'focus-visible:bg-brand-50 focus-visible:outline-2 dark:focus-visible:bg-brand-500/10 focus-visible:-outline-offset-2 focus-visible:outline-ring',
                    )}
                    {...(rowHref && {
                      onClick: (event) => openRow(event, rowHref(row.original)),
                      onAuxClick: (event) => openRow(event, rowHref(row.original)),
                    })}
                    {...(rowHref &&
                      rowLabel && {
                        tabIndex: 0,
                        'aria-label': rowLabel(row.original),
                        onKeyDown: (event: KeyboardEvent<HTMLTableRowElement>) =>
                          openRowByKey(event, rowHref(row.original)),
                      })}
                  >
                    {row.getAllCells().map((cell) => (
                      <TableCell key={cell.id} className={classOf(cell.column.id)}>
                        <table.FlexRender cell={cell} />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
          </TableBody>
        </Table>
      </div>
      {footer}
    </div>
  );
}
