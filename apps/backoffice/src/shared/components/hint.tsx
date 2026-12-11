import { Tooltip, TooltipContent, TooltipTrigger } from '@droppex/ui/components/tooltip';
import type { ComponentProps, ReactElement, ReactNode } from 'react';

/**
 * Infobulle unique de la plateforme (`Tooltip` de `@droppex/ui`) : à utiliser partout au lieu de
 * l'attribut `title` du navigateur, pour le même aspect, le même délai et le même comportement
 * au clavier. L'enfant reçoit les propriétés du déclencheur : un élément simple (`span`,
 * `button`…) ou un composant qui les transmet.
 */
export function Hint({
  label,
  side,
  children,
}: {
  label: ReactNode;
  side?: ComponentProps<typeof TooltipContent>['side'];
  children: ReactElement;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side={side}>{label}</TooltipContent>
    </Tooltip>
  );
}
