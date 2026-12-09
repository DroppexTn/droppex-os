import '../global.css';

import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { I18nextProvider } from 'react-i18next';
import { StatusBar } from 'expo-status-bar';
import { Uniwind, useCSSVariable, useUniwind } from 'uniwind';
import { i18n, restoreLanguage } from '../src/i18n';

// Mode clair par défaut (guide UI/UX §3.7 : lisibilité en plein soleil) ; le mode sombre reste
// disponible par Uniwind.setTheme('dark') quand un réglage sera prévu.
Uniwind.setTheme('light');

export default function RootLayout() {
  const { theme } = useUniwind();
  const background = useCSSVariable('--color-background');

  // Français au premier rendu, puis la langue mémorisée par le livreur (décision n° 45)
  useEffect(() => {
    void restoreLanguage();
  }, []);

  return (
    <I18nextProvider i18n={i18n}>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: {
            backgroundColor: typeof background === 'string' ? background : undefined,
          },
        }}
      />
      <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
    </I18nextProvider>
  );
}
