import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { makeMe } from '@/test/fixtures';
import { renderPage } from '@/test/render';
import { NotificationsPage } from './notifications-page';

describe('NotificationsPage', () => {
  it('onglets Toutes / Non lues, vides en attendant le module notifications', async () => {
    const user = userEvent.setup();
    renderPage(<NotificationsPage />, {
      me: makeMe(),
      path: '/notifications',
      at: '/notifications',
    });

    expect(screen.getByRole('heading', { level: 1, name: 'Notifications' })).toBeInTheDocument();
    expect(screen.getByText('Aucune notification')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Non lues (0)' }));
    expect(await screen.findByText('Aucune notification non lue')).toBeInTheDocument();
  });

  it('ouvre directement l’onglet de l’adresse (?tab=unread)', () => {
    renderPage(<NotificationsPage />, {
      me: makeMe(),
      path: '/notifications',
      at: '/notifications?tab=unread',
    });
    expect(screen.getByRole('tab', { name: 'Non lues (0)' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });
});
