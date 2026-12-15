import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { makeAccount, makeMe } from '@/test/fixtures';
import { renderPage } from '@/test/render';
import { api, server } from '@/test/server';
import { AccountsPage } from './accounts-page';

/** Faux serveur : `total` comptes, découpés selon `page` et `pageSize` comme l'API (n° 96) */
function serveAccounts(total: number) {
  const queries: URLSearchParams[] = [];
  server.use(
    http.get(api('/accounts'), ({ request }) => {
      const params = new URL(request.url).searchParams;
      queries.push(params);
      const page = Number(params.get('page') ?? 1);
      const pageSize = Number(params.get('pageSize') ?? 25);
      const from = (page - 1) * pageSize;
      const items = Array.from(
        { length: Math.max(0, Math.min(pageSize, total - from)) },
        (_, i) => {
          const n = from + i + 1;
          return makeAccount({
            id: `55555555-5555-4555-8555-${String(n).padStart(12, '0')}`,
            businessName: `Boutique ${n}`,
          });
        },
      );
      return HttpResponse.json({ items, page, pageSize, total });
    }),
    http.get(api('/branches'), () => HttpResponse.json([])),
  );
  return queries;
}

const reader = () => makeMe({ permissions: { accounts: 'READ' } });
// 25 lignes à rendre : délai plus long que celui par défaut (1 s) quand toute la suite tourne en parallèle
const summary = (text: string) => screen.findByText(text, undefined, { timeout: 4000 });

describe('Liste des comptes clients : pagination numérotée (décision n° 96)', () => {
  it('Décision 96 : 25 lignes par défaut, page 2 dans l’adresse, boutons des extrémités', async () => {
    const queries = serveAccounts(60);
    const user = userEvent.setup();
    const { router } = renderPage(<AccountsPage />, { me: reader(), path: '/accounts' });

    expect(await summary('1–25 sur 60 comptes')).toBeInTheDocument();
    expect(queries.at(-1)?.get('page')).toBe('1');
    expect(queries.at(-1)?.get('pageSize')).toBe('25');
    expect(screen.getByRole('button', { name: 'Première page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Page précédente' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Aller à la page 1' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    await user.click(screen.getByRole('button', { name: 'Aller à la page 2' }));
    expect(await summary('26–50 sur 60 comptes')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?page=2');
    expect(queries.at(-1)?.get('page')).toBe('2');

    await user.click(screen.getByRole('button', { name: 'Dernière page' }));
    expect(await summary('51–60 sur 60 comptes')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Page suivante' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Dernière page' })).toBeDisabled();
    expect(
      await screen.findAllByRole('link', { name: 'Ouvrir le compte Boutique 60' }),
    ).not.toHaveLength(0);
  });

  it('Décision 96 : changer le nombre de lignes revient à la page 1', async () => {
    const queries = serveAccounts(120);
    const user = userEvent.setup();
    const { router } = renderPage(<AccountsPage />, {
      me: reader(),
      path: '/accounts',
      at: '/accounts?page=3',
    });
    expect(await summary('51–75 sur 120 comptes')).toBeInTheDocument();

    await user.click(screen.getByRole('combobox', { name: 'Lignes par page' }));
    // 25, 50 ou 100 lignes : 10 n'est plus proposé
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      '25',
      '50',
      '100',
    ]);
    await user.click(await screen.findByRole('option', { name: '50' }));
    expect(await summary('1–50 sur 120 comptes')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?pageSize=50');
    expect(queries.at(-1)?.get('pageSize')).toBe('50');
    expect(queries.at(-1)?.get('page')).toBe('1');
  });

  it('Décision 96 : un filtre revient à la page 1', async () => {
    const queries = serveAccounts(60);
    const user = userEvent.setup();
    const { router } = renderPage(<AccountsPage />, {
      me: reader(),
      path: '/accounts',
      at: '/accounts?page=2',
    });
    expect(await summary('26–50 sur 60 comptes')).toBeInTheDocument();

    await user.click(screen.getByRole('combobox', { name: 'Statut' }));
    await user.click(await screen.findByRole('option', { name: 'Désactivé' }));
    await waitFor(() => expect(router.state.location.search).toBe('?status=DISABLED'));
    expect(queries.at(-1)?.get('page')).toBe('1');
  });

  it('Décision 96 : une page au-delà de la fin ramène à la dernière page', async () => {
    serveAccounts(30);
    const { router } = renderPage(<AccountsPage />, {
      me: reader(),
      path: '/accounts',
      at: '/accounts?page=9',
    });
    expect(await summary('26–30 sur 30 comptes')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?page=2');
  });

  it('Décision 96 : une seule page, sans boutons de pages', async () => {
    serveAccounts(3);
    renderPage(<AccountsPage />, { me: reader(), path: '/accounts' });
    expect(await summary('1–3 sur 3 comptes')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument();
  });

  // Plusieurs pages de 25 lignes à rendre : délai plus long que les 5 s par défaut
  it(
    'Décision 96 : « Précédent » du navigateur revient à la page d’avant',
    { timeout: 15_000 },
    async () => {
      serveAccounts(80);
      const user = userEvent.setup();
      const { router } = renderPage(<AccountsPage />, { me: reader(), path: '/accounts' });
      expect(await summary('1–25 sur 80 comptes')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Page suivante' }));
      expect(await summary('26–50 sur 80 comptes')).toBeInTheDocument();
      expect(router.state.location.search).toBe('?page=2');

      await router.navigate(-1);
      expect(await summary('1–25 sur 80 comptes')).toBeInTheDocument();
      expect(router.state.location.search).toBe('');
    },
  );

  it('Décision 96 : une adresse invalide est corrigée (page=abc, pageSize=10)', async () => {
    const queries = serveAccounts(60);
    const { router } = renderPage(<AccountsPage />, {
      me: reader(),
      path: '/accounts',
      at: '/accounts?status=ACTIVE&page=abc&pageSize=10',
    });
    expect(await summary('1–25 sur 60 comptes')).toBeInTheDocument();
    await waitFor(() => expect(router.state.location.search).toBe('?status=ACTIVE'));
    expect(queries.every((q) => q.get('pageSize') === '25')).toBe(true);
  });

  it('Décision 96 : une page au-delà d’une liste vide revient à la page 1', async () => {
    serveAccounts(0);
    const { router } = renderPage(<AccountsPage />, {
      me: reader(),
      path: '/accounts',
      at: '/accounts?page=4',
    });
    await waitFor(() => expect(router.state.location.search).toBe(''));
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument();
  });
});
