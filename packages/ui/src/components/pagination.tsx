import * as React from 'react';
import { cn } from 'cn';
import { MoreHorizontalIcon } from 'lucide-react';
import { Slot } from 'radix-ui';
import { buttonVariants, type Button } from './button';

// Pagination shadcn/ui (Radix), sans texte en dur : les libellés viennent de l'application.
// `PaginationLink` rend un lien, ou un bouton avec `asChild` (pages tenues dans l'état de l'écran).

/** `aria-label` traduit obligatoire (« Pagination ») */
function Pagination({
  className,
  ...props
}: React.ComponentProps<'nav'> & { 'aria-label': string }) {
  return (
    <nav
      data-slot="pagination"
      className={cn('mx-auto flex w-full justify-center', className)}
      {...props}
    />
  );
}

function PaginationContent({ className, ...props }: React.ComponentProps<'ul'>) {
  return (
    <ul
      data-slot="pagination-content"
      className={cn('flex flex-row items-center gap-1', className)}
      {...props}
    />
  );
}

function PaginationItem({ ...props }: React.ComponentProps<'li'>) {
  return <li data-slot="pagination-item" {...props} />;
}

type PaginationLinkProps = {
  isActive?: boolean;
  asChild?: boolean;
} & Pick<React.ComponentProps<typeof Button>, 'size'> &
  React.ComponentProps<'a'>;

function PaginationLink({
  className,
  isActive,
  size = 'icon',
  asChild = false,
  ...props
}: PaginationLinkProps) {
  const Comp = asChild ? Slot.Root : 'a';
  return (
    <Comp
      aria-current={isActive ? 'page' : undefined}
      data-slot="pagination-link"
      data-active={isActive}
      className={cn(
        buttonVariants({ variant: isActive ? 'outline' : 'ghost', size }),
        // Main au survol ; un bouton désactivé n'a pas de survol (`pointer-events-none`)
        'cursor-pointer',
        isActive && 'border-primary text-primary hover:bg-card',
        className,
      )}
      {...props}
    />
  );
}

/** `label` traduit lu par les lecteurs d'écran (« Autres pages ») */
function PaginationEllipsis({
  className,
  label,
  ...props
}: React.ComponentProps<'span'> & { label: string }) {
  return (
    <span
      data-slot="pagination-ellipsis"
      className={cn('flex size-9 items-center justify-center', className)}
      {...props}
    >
      <MoreHorizontalIcon className="size-4" aria-hidden />
      <span className="sr-only">{label}</span>
    </span>
  );
}

export { Pagination, PaginationContent, PaginationEllipsis, PaginationItem, PaginationLink };
