import '@droppex/ui/globals.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AppProviders } from './app/providers';
import { SessionGate } from './app/session-gate';
import { listenParcelChanges } from './features/parcels/parcels-realtime';
import { listenShopChanges } from './features/shops/shops-realtime';
import { listenTeamChanges } from './features/team/team-realtime';
import { queryClient } from './shared/api/query-client';
import { restoreSession, setupApiClient } from './shared/auth/session';
import { installZodMessages } from './shared/forms/zod-messages';
import { realtime } from './shared/realtime';

setupApiClient();
installZodMessages();
// Écrans tenus à jour par les messages du serveur (DAT §9)
listenShopChanges(realtime, queryClient);
listenTeamChanges(realtime, queryClient);
listenParcelChanges(realtime, queryClient);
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
