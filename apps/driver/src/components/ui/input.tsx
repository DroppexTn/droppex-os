import { cn } from '@/lib/utils';
import * as React from 'react';
import { TextInput } from 'react-native';

// Champ react-native-reusables adapté au guide UI/UX §5.5 et §6.2 : 48 dp de haut,
// contour `input` à 3:1, bordure orange (`ring`) pendant la saisie, indication lisible (4,76:1).
function Input({
  className,
  onFocus,
  onBlur,
  ...props
}: React.ComponentProps<typeof TextInput> & React.RefAttributes<TextInput>) {
  const [focused, setFocused] = React.useState(false);
  return (
    <TextInput
      className={cn(
        'h-12 w-full min-w-0 flex-row items-center rounded-xl border border-input bg-card px-3 font-sans text-base leading-5 text-foreground placeholder:text-muted-foreground',
        focused && 'border-2 border-ring px-[11px]',
        props.editable === false && 'opacity-50',
        className,
      )}
      onFocus={(event) => {
        setFocused(true);
        onFocus?.(event);
      }}
      onBlur={(event) => {
        setFocused(false);
        onBlur?.(event);
      }}
      {...props}
    />
  );
}

export { Input };
