import '@droppex/ui/globals.css';
import { Toaster } from '@droppex/ui/components/sonner';
import { TooltipProvider } from '@droppex/ui/components/tooltip';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import App from './App.tsx';
import { i18n } from './shared/i18n';

const root = document.getElementById('root');
if (!root) throw new Error('Élément #root introuvable');

createRoot(root).render(
  <StrictMode>
    <I18nextProvider i18n={i18n}>
      <TooltipProvider>
        <App />
        <Toaster />
      </TooltipProvider>
    </I18nextProvider>
  </StrictMode>,
);
