import { cn } from '@/lib/utils';
import * as SwitchPrimitives from '@rn-primitives/switch';

// Interrupteur react-native-reusables agrandi pour le doigt (guide UI/UX §5.5) :
// 28 × 48 dp affichés, zone touchable portée à 48 dp de haut ; piste éteinte `input` à 3:1.
function Switch({
  className,
  hitSlop,
  ...props
}: React.ComponentProps<typeof SwitchPrimitives.Root>) {
  return (
    <SwitchPrimitives.Root
      className={cn(
        'h-7 w-12 shrink-0 flex-row items-center rounded-full border border-transparent px-0.5',
        props.checked ? 'bg-primary' : 'bg-input',
        props.disabled && 'opacity-50',
        className,
      )}
      hitSlop={hitSlop ?? 10}
      {...props}
    >
      <SwitchPrimitives.Thumb
        className={cn(
          'size-6 rounded-full bg-card shadow-sm',
          props.checked ? 'translate-x-5' : 'translate-x-0',
        )}
      />
    </SwitchPrimitives.Root>
  );
}

export { Switch };
