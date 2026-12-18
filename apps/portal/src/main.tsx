import '@droppex/ui/globals.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AppProviders } from './app/providers';
import { SessionGate } from './app/session-gate';
import { restoreSession, setupApiClient } from './shared/auth/session';
import { installZodMessages } from './shared/forms/zod-messages';

setupApiClient();
installZodMessages();
// Reprise de la session par le cookie de renouvellement, avant le premier écran (DAT §10)
void restoreSession();

const root = document.getElementById('root');
if (!root) throw new Error('Élément #root introuvable');

createRoot(root).render(
  <StrictMode>
    <AppProviders>
      <SessionGate />
    </AppProviders>
  </StrictMode>,
);
