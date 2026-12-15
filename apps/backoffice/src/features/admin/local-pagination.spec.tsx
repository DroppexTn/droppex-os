import type { Circuit } from '@droppex/api-client';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { BRANCH_SOUSSE, makeMe, makeRole } from '@/test/fixtures';
import { renderPage } from '@/test/render';
import { api, server } from '@/test/server';
import { CircuitsPage } from './geo/circuits-page';
import { RolesPage } from './roles/roles-page';

// Rôles et circuits : listes courtes chargées en entier, découpées en pages dans le navigateur
// avec le même pied de liste que les listes paginées par l'API (décision n° 96).

const id = (prefix: string, n: number) => `${prefix}-4444-4444-8444-${String(n).padStart(12, '0')}`;

function makeCircuit(n: number): Circuit {
  return {
    id: id('77777777', n),
    branchId: BRANCH_SOUSSE,
    code: `SOU-${String(n).padStart(2, '0')}`,
    name: `Circuit ${n}`,
    zone: 'A',
    openDays: [1, 2, 3, 4, 5, 6],
    delegationCount: 3,
    version: 1,
  };
}

describe('Rôles : pagination numérotée (décision n° 96)', () => {
  it('Décision 96 : 25 rôles par page, page suivante dans l’adresse', async () => {
    server.use(
      http.get(api('/admin/roles'), () =>
        HttpResponse.json(
          Array.from({ length: 30 }, (_, i) =>
            makeRole({ id: id('66666666', i + 1), name: `Rôle ${i + 1}`, code: null }),
          ),
        ),
      ),
    );
    const user = userEvent.setup();
    const { router } = renderPage(<RolesPage />, {
      me: makeMe({ permissions: { access: 'READ' } }),
      path: '/admin/roles',
    });

    expect(await screen.findByText('1–25 sur 30 rôles')).toBeInTheDocument();
    expect(screen.getAllByText('Rôle 25', { exact: true }).length).toBeGreaterThan(0);
    expect(screen.queryAllByText('Rôle 26', { exact: true })).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: 'Page suivante' }));
    expect(await screen.findByText('26–30 sur 30 rôles')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?page=2');
    expect(screen.getAllByText('Rôle 26', { exact: true }).length).toBeGreaterThan(0);
  });
});

describe('Circuits : pagination numérotée (décision n° 96)', () => {
  it('Décision 96 : 10 lignes par page dans l’adresse, page au-delà de la fin ramenée', async () => {
    server.use(
      http.get(api('/circuits'), () =>
        HttpResponse.json(Array.from({ length: 12 }, (_, i) => makeCircuit(i + 1))),
      ),
      http.get(api('/branches'), () => HttpResponse.json([])),
    );
    const { router } = renderPage(<CircuitsPage />, {
      me: makeMe({ permissions: { 'ops.circuits': 'READ' } }),
      path: '/circuits',
      at: '/circuits?pageSize=10&page=5',
    });

    expect(await screen.findByText('11–12 sur 12 circuits')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?pageSize=10&page=2');
    expect((await screen.findAllByText('Circuit 12', { exact: true })).length).toBeGreaterThan(0);
    expect(screen.queryAllByText('Circuit 1', { exact: true })).toHaveLength(0);
  });
});
