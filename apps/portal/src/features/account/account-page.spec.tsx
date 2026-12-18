import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { sessionState } from '@/shared/auth/session-store';
import { api, server } from '@/test/server';
import { makeMe } from '@/test/fixtures';
import { renderPage } from '@/test/render';
import { AccountPage } from './account-page';

describe('Mon compte du client (DS-03 §2 « Settings », étape 0)', () => {
  it('identité en lecture, rôle du propriétaire, sans périmètre (un client ne voit que son compte)', async () => {
    renderPage(<AccountPage />, { me: makeMe() });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Mon compte' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Amira Ben Salah')).toBeInTheDocument();
    expect(screen.getByText('Marchand Lite')).toBeInTheDocument();
    expect(screen.getByText('Boutique Amira')).toBeInTheDocument();
    expect(screen.getByText('Dropship Lite')).toBeInTheDocument();
    expect(screen.getByText('Rôle')).toBeInTheDocument();
    expect(screen.queryByText('Périmètre')).not.toBeInTheDocument();
    expect(
      screen.getByText(/gérées par Droppex : pour les modifier, contactez votre commercial/),
    ).toBeInTheDocument();
  });

  it('décision n° 45 : la langue propose fr, en et ar', async () => {
    const user = userEvent.setup();
    renderPage(<AccountPage />, { me: makeMe() });
    await user.click(await screen.findByRole('combobox', { name: 'Langue' }));
    const list = await screen.findByRole('listbox');
    expect(within(list).getByRole('option', { name: 'Français' })).toBeInTheDocument();
    expect(within(list).getByRole('option', { name: 'English' })).toBeInTheDocument();
    expect(within(list).getByRole('option', { name: 'العربية' })).toBeInTheDocument();
  });

  it('décision n° 50 : changer son mot de passe ferme la session, à rouvrir avec le nouveau', async () => {
    let sent: unknown;
    server.use(
      http.post(api('/auth/password'), async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ passwordWarnings: [] });
      }),
      http.post(api('/auth/logout'), () => new HttpResponse(null, { status: 204 })),
    );
    const user = userEvent.setup();
    renderPage(<AccountPage />, { me: makeMe() });
    await user.type(await screen.findByLabelText(/^Mot de passe actuel/), 'provisoire1');
    await user.type(screen.getByLabelText(/^Nouveau mot de passe/), 'nouveau-mdp-2026');
    await user.type(
      screen.getByLabelText(/^Confirmer le nouveau mot de passe/),
      'nouveau-mdp-2026',
    );
    await user.click(screen.getByRole('button', { name: 'Changer le mot de passe' }));
    await screen.findByText('autre page').catch(() => undefined);
    expect(sent).toEqual({ currentPassword: 'provisoire1', newPassword: 'nouveau-mdp-2026' });
    expect(sessionState()).toMatchObject({ status: 'anonymous', notice: 'PASSWORD_CHANGED' });
  });
});

describe('Décision n° 60 : changer son mot de passe', () => {
  it('compte aux mots de passe faibles permis : règle affichée, avertissement sans blocage', async () => {
    const user = userEvent.setup();
    renderPage(<AccountPage />, {
      me: makeMe({ passwordPolicy: { minLength: 6, recommendedLength: 8, weakAllowed: true } }),
    });
    expect(
      await screen.findByText(
        'Votre compte accepte les mots de passe simples : 6 caractères minimum. Un mot de passe plus long reste plus sûr.',
      ),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Nouveau mot de passe/), '123456');
    expect(screen.getByRole('status')).toHaveTextContent(
      'Mot de passe faible : moins de 8 caractères, trop simple.',
    );
  });

  it('règle normale : longueur demandée, pas d’avertissement en direct', async () => {
    const user = userEvent.setup();
    renderPage(<AccountPage />, { me: makeMe() });
    expect(await screen.findByText(/8 caractères minimum\.$/)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Nouveau mot de passe/), '123456');
    expect(screen.queryByText('Mot de passe faible :')).not.toBeInTheDocument();
  });
});
