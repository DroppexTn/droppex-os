import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderRoutes } from '@/test/render';
import { DataTable } from './data-table';

const rows = [{ id: 'a1', name: 'Amine' }];

function table() {
  return (
    <DataTable
      caption="Liste"
      columns={[
        { id: 'name', header: 'Nom', cell: (row) => row.name },
        { id: 'action', header: 'Action', cell: () => <button type="button">Agir</button> },
      ]}
      data={rows}
      rowKey={(row) => row.id}
      rowHref={(row) => `/items/${row.id}`}
      rowLabel={(row) => `Ouvrir ${row.name}`}
      empty={<p>vide</p>}
    />
  );
}

function setup() {
  return renderRoutes([
    { path: '/', element: table() },
    { path: '/items/:id', element: <p>fiche</p> },
  ]);
}

describe('Guide UI/UX §6.5 : ligne de tableau cliquable', () => {
  it('un clic n’importe où sur la ligne ouvre la fiche', async () => {
    const { router } = setup();
    await userEvent.click(screen.getByText('Amine'));
    expect(router.state.location.pathname).toBe('/items/a1');
  });

  it('un bouton de la ligne garde son propre clic', async () => {
    const { router } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Agir' }));
    expect(router.state.location.pathname).toBe('/');
  });

  it('au clavier : Tab jusqu’à la ligne, puis Entrée ouvre la fiche', async () => {
    const { router } = setup();
    const row = screen.getByRole('row', { name: 'Ouvrir Amine' });
    await userEvent.tab();
    expect(row).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(router.state.location.pathname).toBe('/items/a1');
  });
});
