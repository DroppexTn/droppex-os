import { TextClassContext } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { cva, type VariantProps } from 'class-variance-authority';
import { Pressable } from 'react-native';

// Bouton react-native-reusables adapté au guide UI/UX §5.5 et §6.1 :
// cibles tactiles de 48 dp minimum, état « appuyé » visible, contours à 3:1 (jeton `input`).
const buttonVariants = cva('shrink-0 flex-row items-center justify-center gap-2 rounded-xl', {
  variants: {
    variant: {
      default: 'bg-primary active:bg-primary-active',
      destructive: 'bg-destructive active:opacity-90',
      outline: 'border border-input bg-card active:bg-muted',
      secondary: 'bg-secondary active:bg-muted-foreground/20',
      ghost: 'active:bg-muted',
      link: '',
    },
    size: {
      default: 'h-12 px-5',
      sm: 'h-10 px-4', // 40 dp affichés, 48 dp touchables (hitSlop)
      lg: 'h-14 px-6', // actions principales de la tournée
      icon: 'size-12',
    },
  },
  defaultVariants: {
    variant: 'default',
    size: 'default',
  },
});

const buttonTextVariants = cva('font-semibold text-foreground', {
  variants: {
    variant: {
      default: 'text-primary-foreground',
      destructive: 'text-white dark:text-background',
      outline: 'text-foreground',
      secondary: 'text-secondary-foreground',
      ghost: 'text-foreground',
      link: 'text-brand-700 underline dark:text-brand-400',
    },
    size: {
      default: 'text-base',
      sm: 'text-sm',
      lg: 'text-lg',
      icon: '',
    },
  },
  defaultVariants: {
    variant: 'default',
    size: 'default',
  },
});

type ButtonProps = React.ComponentProps<typeof Pressable> &
  React.RefAttributes<typeof Pressable> &
  VariantProps<typeof buttonVariants>;

function Button({ className, variant, size, hitSlop, ...props }: ButtonProps) {
  return (
    <TextClassContext.Provider value={buttonTextVariants({ variant, size })}>
      <Pressable
        className={cn(props.disabled && 'opacity-50', buttonVariants({ variant, size }), className)}
        role="button"
        hitSlop={hitSlop ?? (size === 'sm' ? 4 : undefined)}
        {...props}
      />
    </TextClassContext.Provider>
  );
}

export { Button, buttonTextVariants, buttonVariants };
export type { ButtonProps };
