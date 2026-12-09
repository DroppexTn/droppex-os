import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { makeMe } from '@/test/fixtures';
import { renderRoutes } from '@/test/render';
import { LockableButton, RequireCan } from './guards';

const protectedRoutes = [
  {
    element: <RequireCan feature="access" level="READ" />,
    children: [{ path: '/', element: <p>Écran des comptes</p> }],
  },
];

describe('DAT §10 : écrans gardés par droits', () => {
  it('fonction Masquée : page 403 qui nomme le droit demandé', () => {
    renderRoutes(protectedRoutes, { me: makeMe({ permissions: {} }) });
    expect(screen.getByRole('heading', { name: 'Accès refusé' })).toBeInTheDocument();
    expect(screen.getByText(/« Comptes, rôles et droits » au niveau Lecture/)).toBeInTheDocument();
    expect(screen.queryByText('Écran des comptes')).not.toBeInTheDocument();
  });

  it('niveau suffisant : l’écran s’affiche', () => {
    renderRoutes(protectedRoutes, { me: makeMe({ permissions: { access: 'WRITE' } }) });
    expect(screen.getByText('Écran des comptes')).toBeInTheDocument();
  });
});

describe('Guide UI/UX principe 6 : action non permise', () => {
  it('le bouton est verrouillé et la raison s’affiche en infobulle', async () => {
    const user = userEvent.setup();
    renderRoutes([
      {
        path: '/',
        element: (
          <LockableButton lockedReason="Demande le niveau Validation">Archiver</LockableButton>
        ),
      },
    ]);
    const button = screen.getByRole('button', { name: 'Archiver' });
    expect(button).toBeDisabled();
    await user.hover(button.parentElement!);
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Demande le niveau Validation');
  });
});
