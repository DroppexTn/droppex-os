import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Outlet } from 'react-router';
import { describe, expect, it } from 'vitest';
import { makeMe } from '@/test/fixtures';
import { renderRoutes } from '@/test/render';
import { GlobalSearch } from './global-search';

// La palette vit dans la coquille : elle reste montée d'une page à l'autre
const routes = [
  {
    element: (
      <>
        <GlobalSearch />
        <Outlet />
      </>
    ),
    children: [
      { path: '/', element: <h1>Tableau de bord</h1> },
      { path: '/account', element: <h1>Page Mon compte</h1> },
      { path: '/notifications', element: <h1>Page Notifications</h1> },
    ],
  },
];

describe('Guide UI/UX §5.1 : palette de recherche du portail', () => {
  it('propose les écrans du menu et de l’en-tête, et ouvre celui choisi', async () => {
    const user = userEvent.setup();
    renderRoutes(routes, { me: makeMe() });

    await user.keyboard('{Control>}k{/Control}');
    const dialog = await screen.findByRole('dialog', { name: 'Recherche globale' });
    expect(dialog).toBeInTheDocument();
    for (const name of ['Tableau de bord', 'Mon compte', 'Notifications']) {
      expect(screen.getByRole('option', { name })).toBeInTheDocument();
    }
    // Le verrouillage n'est pas activé : pas d'action « Verrouiller l'écran »
    expect(screen.queryByRole('option', { name: /Verrouiller/ })).toBeNull();

    await user.click(screen.getByRole('option', { name: 'Mon compte' }));
    expect(await screen.findByRole('heading', { name: 'Page Mon compte' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('rouverte après une recherche, elle repart vide et propose tous les écrans', async () => {
    const user = userEvent.setup();
    renderRoutes(routes, { me: makeMe() });

    // Première ouverture : filtrer sur « compte » puis choisir Mon compte
    await user.keyboard('{Control>}k{/Control}');
    await user.type(await screen.findByRole('combobox'), 'compte');
    expect(screen.queryByRole('option', { name: 'Tableau de bord' })).toBeNull();
    await user.click(screen.getByRole('option', { name: 'Mon compte' }));
    expect(await screen.findByRole('heading', { name: 'Page Mon compte' })).toBeInTheDocument();

    // Seconde ouverture : la recherche précédente ne doit plus filtrer
    await user.keyboard('{Control>}k{/Control}');
    const input = await screen.findByRole('combobox');
    expect(input).toHaveValue('');
    for (const name of ['Tableau de bord', 'Mon compte', 'Notifications']) {
      expect(screen.getByRole('option', { name })).toBeInTheDocument();
    }
  });
});
