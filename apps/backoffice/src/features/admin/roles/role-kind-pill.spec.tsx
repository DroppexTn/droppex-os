import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderPage } from '@/test/render';
import { RoleKindPill } from './role-kind-pill';

describe('Décision n° 50 : type d’un rôle', () => {
  it('rôle système et rôle personnalisé nommés en clair', () => {
    renderPage(
      <>
        <RoleKindPill system />
        <RoleKindPill system={false} />
      </>,
    );
    expect(screen.getByText('Rôle système')).toBeInTheDocument();
    expect(screen.getByText('Rôle personnalisé')).toBeInTheDocument();
  });

  it('avec explication : focalisable et lue par les lecteurs d’écran', () => {
    renderPage(<RoleKindPill system withHint />);
    expect(
      screen.getByText('Fourni avec la plateforme : il ne peut pas être supprimé.'),
    ).toHaveClass('sr-only');
  });
});
