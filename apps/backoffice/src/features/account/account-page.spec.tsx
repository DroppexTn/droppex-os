import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { makeMe } from '@/test/fixtures';
import { renderPage } from '@/test/render';
import { AccountPage } from './account-page';

describe('Décision n° 60 : changer son mot de passe', () => {
  it('compte aux mots de passe faibles permis : règle affichée, avertissement sans blocage', async () => {
    const user = userEvent.setup();
    renderPage(<AccountPage />, {
      me: makeMe({ passwordPolicy: { minLength: 6, recommendedLength: 12, weakAllowed: true } }),
    });
    expect(
      await screen.findByText(
        'Votre compte accepte les mots de passe simples : 6 caractères minimum. Un mot de passe plus long reste plus sûr.',
      ),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Nouveau mot de passe/), '123456');
    expect(screen.getByRole('status')).toHaveTextContent(
      'Mot de passe faible : moins de 12 caractères, trop simple.',
    );
  });

  it('règle normale : longueur demandée, pas d’avertissement en direct', async () => {
    const user = userEvent.setup();
    renderPage(<AccountPage />, { me: makeMe() });
    expect(await screen.findByText(/12 caractères minimum\.$/)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Nouveau mot de passe/), '123456');
    expect(screen.queryByText('Mot de passe faible :')).not.toBeInTheDocument();
  });
});
