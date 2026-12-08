import '../global.css';

import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Uniwind, useCSSVariable, useUniwind } from 'uniwind';

// Mode clair par défaut (guide UI/UX §3.7 : lisibilité en plein soleil) ; le mode sombre reste
// disponible par Uniwind.setTheme('dark') quand un réglage sera prévu.
Uniwind.setTheme('light');

export default function RootLayout() {
  const { theme } = useUniwind();
  const background = useCSSVariable('--color-background');

  return (
    <>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: {
            backgroundColor: typeof background === 'string' ? background : undefined,
          },
        }}
      />
      <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
    </>
  );
}
