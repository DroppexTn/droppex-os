import { cn } from 'cn';

// Squelettes gris (guide UI/UX §1, règle 7). Gris translucide tiré de `muted-foreground` plutôt que
// `bg-accent` de shadcn : chez Droppex `accent` est un orange très pâle, invisible sur une carte blanche.
// Translucide, il reste visible sur carte comme sur fond de page, en clair comme en sombre.
function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn(
        'animate-pulse rounded-md bg-muted-foreground/20 motion-reduce:animate-none',
        className,
      )}
      {...props}
    />
  );
}

export { Skeleton };
