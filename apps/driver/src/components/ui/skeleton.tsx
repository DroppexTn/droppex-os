import { cn } from '@/lib/utils';
import * as React from 'react';
import { AccessibilityInfo, Animated, type View } from 'react-native';

// Squelette gris (guide UI/UX §1, règle 7), même teinte que sur le web : gris translucide
// tiré de `muted-foreground`, visible sur carte comme sur fond de page.
// Animated de React Native plutôt que Reanimated (pas de module natif en plus) ;
// pas de clignotement si le téléphone demande de réduire les animations.
const duration = 1000;

function Skeleton({
  className,
  style,
  ...props
}: React.ComponentProps<typeof View> & React.RefAttributes<View>) {
  const [opacity] = React.useState(() => new Animated.Value(1));

  React.useEffect(() => {
    let loop: Animated.CompositeAnimation | undefined;
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (cancelled || reduced) return;
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(opacity, { toValue: 0.5, duration, useNativeDriver: true }),
          Animated.timing(opacity, { toValue: 1, duration, useNativeDriver: true }),
        ]),
      );
      loop.start();
    });
    return () => {
      cancelled = true;
      loop?.stop();
    };
  }, [opacity]);

  return (
    <Animated.View
      aria-hidden
      style={[{ opacity }, style]}
      className={cn('rounded-md bg-muted-foreground/20', className)}
      {...props}
    />
  );
}

export { Skeleton };
