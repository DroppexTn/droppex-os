import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { makeMe, makeUser } from '@/test/fixtures';
import { renderPage } from '@/test/render';
import { api, server } from '@/test/server';
import { UsersPage } from './users-page';

/** Faux serveur : `total` comptes, découpés selon `page` et `pageSize` comme l'API (n° 96) */
function serveUsers(total: number) {
  const queries: URLSearchParams[] = [];
  server.use(
    http.get(api('/admin/users'), ({ request }) => {
      const params = new URL(request.url).searchParams;
      queries.push(params);
      const page = Number(params.get('page') ?? 1);
      const pageSize = Number(params.get('pageSize') ?? 25);
      const from = (page - 1) * pageSize;
      const items = Array.from(
        { length: Math.max(0, Math.min(pageSize, total - from)) },
        (_, i) => {
          const n = from + i + 1;
          return makeUser({
            id: `33333333-3333-4333-8333-${String(n).padStart(12, '0')}`,
            displayName: `Agent ${n}`,
            email: `agent-${n}@droppex.com`,
          });
        },
      );
      return HttpResponse.json({ items, page, pageSize, total });
    }),
    http.get(api('/admin/roles'), () => HttpResponse.json([])),
    http.get(api('/branches'), () => HttpResponse.json([])),
  );
  return queries;
}

const admin = () => makeMe({ permissions: { access: 'APPROVE' } });

describe('Liste des comptes du personnel : pagination numérotée (décision n° 96)', () => {
  it('Décision 96 : 25 lignes par défaut, page suivante dans l’adresse', async () => {
    const queries = serveUsers(40);
    const user = userEvent.setup();
    const { router } = renderPage(<UsersPage />, { me: admin(), path: '/admin/users' });

    expect(await screen.findByText('1–25 sur 40 comptes')).toBeInTheDocument();
    expect(queries.at(-1)?.get('page')).toBe('1');
    expect(queries.at(-1)?.get('pageSize')).toBe('25');
    expect(screen.queryByRole('button', { name: 'Afficher plus' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Page suivante' }));
    expect(await screen.findByText('26–40 sur 40 comptes')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?page=2');
    expect(screen.getByRole('button', { name: 'Page suivante' })).toBeDisabled();
  });

  it('Décision 96 : un filtre revient à la page 1', async () => {
    const queries = serveUsers(120);
    const user = userEvent.setup();
    const { router } = renderPage(<UsersPage />, {
      me: admin(),
      path: '/admin/users',
      at: '/admin/users?page=2&pageSize=50',
    });
    expect(await screen.findByText('51–100 sur 120 comptes')).toBeInTheDocument();

    await user.click(screen.getByRole('combobox', { name: 'Statut' }));
    await user.click(await screen.findByRole('option', { name: 'Désactivé' }));
    await waitFor(() => expect(router.state.location.search).toBe('?pageSize=50&status=DISABLED'));
    expect(queries.at(-1)?.get('page')).toBe('1');
    expect(queries.at(-1)?.get('pageSize')).toBe('50');
  });
});
