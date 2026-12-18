import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { makeMe } from '@/test/fixtures';
import { renderRoutes } from '@/test/render';
import { GlobalSearch } from './global-search';

const routes = [
  {
    path: '/',
    element: (
      <>
        <GlobalSearch />
        <h1>Tableau de bord</h1>
      </>
    ),
  },
  { path: '/account', element: <h1>Page Mon compte</h1> },
  { path: '/notifications', element: <h1>Page Notifications</h1> },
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
});
