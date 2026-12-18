import { Kbd, KbdGroup } from '@droppex/ui/components/kbd';
import { cn } from '@droppex/ui/lib/utils';
import { LOCK_SHORTCUT } from './lock-actions';

/** Touches du raccourci de verrouillage, une par une (lues par les lecteurs d'écran dans l'aide). */
export function LockShortcutKeys({ className }: { className?: string }) {
  return (
    <KbdGroup className={cn(className)} aria-hidden>
      {LOCK_SHORTCUT.keys.map((key) => (
        <Kbd key={key}>{key}</Kbd>
      ))}
    </KbdGroup>
  );
}
