import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderPage } from '@/test/render';
import { UserIdentity, UserRolesSummary } from './user-pills';

const roles = [
  { id: 'r1', name: 'Dispatcher' },
  { id: 'r2', name: 'Caissier' },
  { id: 'r3', name: 'Chef Dépôt' },
];

describe('Décision n° 50 : type et rôles d’un compte dans la liste', () => {
  it('icône du type avant le nom, type lu par les lecteurs d’écran', () => {
    renderPage(<UserIdentity name="Amine Ben" email="a.ben@droppex.com" audience="DRIVER" />);
    expect(screen.getByText('Amine Ben')).toBeInTheDocument();
    expect(screen.getByText('a.ben@droppex.com')).toBeInTheDocument();
    expect(screen.getByText('(Livreur)')).toHaveClass('sr-only');
  });

  it('deux rôles puis « +N » qui nomme les autres', () => {
    renderPage(<UserRolesSummary roles={roles} interactive />);
    expect(screen.getByText('Dispatcher')).toBeInTheDocument();
    expect(screen.getByText('Caissier')).toBeInTheDocument();
    expect(screen.queryByText('Chef Dépôt')).not.toBeInTheDocument();
    expect(screen.getByText('+1')).toBeInTheDocument();
    expect(screen.getByText('1 autre rôle : Chef Dépôt')).toBeInTheDocument();
  });

  it('sans rôle : le dit au lieu d’une case vide', () => {
    renderPage(<UserRolesSummary roles={[]} />);
    expect(screen.getByText('Aucun rôle')).toBeInTheDocument();
  });
});
