import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { routes } from '@/app/router';
import { sessionState } from '@/shared/auth/session-store';
import { changeLanguage } from '@/shared/i18n';
import { makeMe } from '@/test/fixtures';
import { renderRoutes } from '@/test/render';
import { api, problem, server } from '@/test/server';

const CHALLENGE = {
  status: 'MFA_REQUIRED',
  challengeToken: 'challenge-1',
  channel: 'email',
  destination: 'a***@droppex.com',
  expiresIn: 300,
};

async function signIn(identifier: string, password: string) {
  const user = userEvent.setup();
  renderRoutes(routes, { at: '/login' });
  await user.type(await screen.findByLabelText(/^E-mail ou téléphone/), identifier);
  await user.type(screen.getByLabelText(/^Mot de passe/), password);
  await user.click(screen.getByRole('button', { name: 'Se connecter' }));
  return user;
}

describe('Connexion au portail (DAT §10, décisions n° 48, 70 et 98)', () => {
  it('guide UI/UX §6.2 : pas d’erreur avant l’envoi, message qui suit la langue, effacé à la saisie', async () => {
    const user = userEvent.setup();
    renderRoutes(routes, { at: '/login' });
    const identifier = await screen.findByLabelText(/^E-mail ou téléphone/);
    expect(identifier).toHaveFocus();

    // Quitter le champ (vers la pilule langue et thème) ne signale encore rien
    await user.tab();
    expect(screen.queryByText('Champ obligatoire')).not.toBeInTheDocument();
    expect(identifier).toHaveAttribute('aria-invalid', 'false');

    await user.click(screen.getByRole('button', { name: 'Se connecter' }));
    expect(await screen.findAllByText('Champ obligatoire')).toHaveLength(2);

    try {
      await act(() => changeLanguage('en'));
      expect(await screen.findAllByText('Required field')).toHaveLength(2);
    } finally {
      await act(() => changeLanguage('fr'));
    }

    await user.type(screen.getByLabelText(/^E-mail ou téléphone/), 'amira@example.tn');
    await waitFor(() => expect(screen.getAllByText('Champ obligatoire')).toHaveLength(1));
  });

  it('identifiants refusés : message traduit depuis le code du serveur, mot de passe vidé', async () => {
    server.use(http.post(api('/auth/login'), () => problem(401, 'AUTH_INVALID_CREDENTIALS')));
    await signIn('amira@example.tn', 'mauvais');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Identifiant ou mot de passe incorrect',
    );
    expect(screen.getByLabelText(/^Mot de passe/)).toHaveValue('');
  });

  it('décision n° 48 : mot de passe, puis code reçu par e-mail, puis accueil', async () => {
    let verifiedWith: unknown;
    server.use(
      http.post(api('/auth/login'), () => HttpResponse.json(CHALLENGE)),
      http.post(api('/auth/mfa/verify'), async ({ request }) => {
        verifiedWith = await request.json();
        return HttpResponse.json({
          status: 'AUTHENTICATED',
          accessToken: 'access-1',
          expiresIn: 900,
        });
      }),
      http.get(api('/me'), () => HttpResponse.json(makeMe())),
    );
    const user = await signIn('amira@example.tn', 'Admin123??');

    expect(
      await screen.findByText('Saisir le code envoyé à a***@droppex.com.'),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText('Code reçu'), '123456');

    expect(await screen.findByRole('heading', { name: 'Tableau de bord' })).toBeInTheDocument();
    expect(verifiedWith).toEqual({ challengeToken: 'challenge-1', code: '123456' });
    expect(sessionState()).toMatchObject({ status: 'authenticated', accessToken: 'access-1' });
  });

  it('décision n° 98 : connexion par le téléphone 1, sans en-tête X-Droppex-Client (application web)', async () => {
    let client: string | null = 'non lu';
    let sent: unknown;
    server.use(
      http.post(api('/auth/login'), async ({ request }) => {
        client = request.headers.get('X-Droppex-Client');
        sent = await request.json();
        return HttpResponse.json({
          status: 'AUTHENTICATED',
          accessToken: 'access-2',
          expiresIn: 900,
        });
      }),
      http.get(api('/me'), () => HttpResponse.json(makeMe())),
    );
    await signIn('98450123', 'provisoire1');

    expect(await screen.findByRole('heading', { name: 'Tableau de bord' })).toBeInTheDocument();
    expect(sent).toEqual({ identifier: '98450123', password: 'provisoire1' });
    expect(client).toBeNull();
  });

  it('miroir de la décision n° 52 : un profil du personnel est refusé par le portail et sa session fermée', async () => {
    let loggedOut = false;
    server.use(
      http.post(api('/auth/login'), () =>
        HttpResponse.json({
          status: 'AUTHENTICATED',
          accessToken: 'access-staff',
          expiresIn: 900,
        }),
      ),
      http.get(api('/me'), () => HttpResponse.json(makeMe({ audience: 'STAFF' }))),
      http.post(api('/auth/logout'), () => {
        loggedOut = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await signIn('chef.depot@droppex.com', 'Admin123??');

    expect(
      await screen.findByText('Espace réservé aux clients Droppex', {
        selector: '[data-slot="alert-title"]',
      }),
    ).toBeInTheDocument();
    await waitFor(() => expect(loggedOut).toBe(true));
    expect(sessionState()).toMatchObject({
      status: 'anonymous',
      accessToken: null,
      notice: 'CLIENTS_ONLY',
    });
  });
});
