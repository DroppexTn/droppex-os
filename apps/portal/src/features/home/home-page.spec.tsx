import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeMe } from '@/test/fixtures';
import { renderPage } from '@/test/render';
import { HomePage } from './home-page';

describe('Tableau de bord du client (DS-03 §2 et §3, en attente des modules : DAT §18)', () => {
  it('salue le client par son prénom et annonce les services à venir sans faux écran', async () => {
    renderPage(<HomePage />, { me: makeMe({ displayName: 'Amira Ben Salah' }) });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Tableau de bord' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Bonjour Amira, bienvenue dans votre espace Droppex.')).toBeVisible();
    // Offre et raison sociale du compte, à côté du titre (DS-03)
    expect(screen.getByText('Dropship Lite')).toBeVisible();
    expect(screen.getByText('Boutique Amira')).toBeVisible();
    expect(screen.getByText('Bientôt disponible')).toBeVisible();

    // Les 10 menus de DS-03 §2, informatifs : ni lien ni bouton
    const upcoming = screen.getByRole('region', { name: 'Ce qui vous attend' });
    const items = within(upcoming).getAllByRole('listitem');
    expect(items).toHaveLength(10);
    expect(within(upcoming).queryAllByRole('link')).toHaveLength(0);
    expect(within(upcoming).queryAllByRole('button')).toHaveLength(0);
    expect(within(upcoming).getAllByText('À venir')).toHaveLength(10);
    expect(within(items[0]!).getByText('Tableau de bord')).toBeInTheDocument();
    expect(within(items[9]!).getByText('Paramètres')).toBeInTheDocument();

    // Seule action réelle
    expect(screen.getByRole('link', { name: 'Gérer mon compte' })).toHaveAttribute(
      'href',
      '/account',
    );
  });

  it('compte Pro Sender : la pastille suit l’offre du compte (DS-04)', async () => {
    renderPage(<HomePage />, {
      me: makeMe({ account: { id: 'a', businessName: 'Maison Pro', offer: 'PRO' } }),
    });
    expect(await screen.findByText('Pro Sender')).toBeVisible();
    expect(screen.getByText('Maison Pro')).toBeVisible();
    expect(screen.queryByText('Dropship Lite')).not.toBeInTheDocument();
  });
});
