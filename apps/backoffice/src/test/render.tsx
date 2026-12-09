import type { Me } from '@droppex/api-client';
import { TooltipProvider } from '@droppex/ui/components/tooltip';
import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { I18nextProvider } from 'react-i18next';
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router';
import { queryClient } from '@/shared/api/query-client';
import { ME_QUERY_KEY } from '@/shared/auth/session';
import { setSession } from '@/shared/auth/session-store';
import { i18n } from '@/shared/i18n';

interface RenderOptions {
  /** Utilisateur connecté (`GET /me` déjà en cache) ; absent : personne n'est connecté */
  me?: Me;
  /** Adresse de départ */
  at?: string;
}

/** Monte des routes avec les fournisseurs de l'application (cache, langues, infobulles). */
export function renderRoutes(routes: RouteObject[], { me, at = '/' }: RenderOptions = {}) {
  if (me) {
    queryClient.setQueryData(ME_QUERY_KEY, me);
    setSession({ status: 'authenticated', accessToken: 'test-token' });
  }
  const router = createMemoryRouter(routes, { initialEntries: [at] });
  const view = render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <TooltipProvider delayDuration={0}>
          <RouterProvider router={router} />
        </TooltipProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
  return { ...view, router };
}

/** Monte un seul écran à une adresse donnée */
export function renderPage(element: ReactElement, options: RenderOptions & { path?: string } = {}) {
  const { path = '/', ...rest } = options;
  return renderRoutes(
    [
      { path, element },
      { path: '*', element: <p>autre page</p> },
    ],
    {
      ...rest,
      at: rest.at ?? path,
    },
  );
}
