import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { routes } from '@/app/router';
import { sessionState } from '@/shared/auth/session-store';
import { API_URL } from '@/shared/config';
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

/** Réponses communes de l'espace connecté (agences du sélecteur, état des services) */
function shellHandlers() {
  return [
    http.get(api('/branches'), () => HttpResponse.json([])),
    http.get(`${API_URL}/health`, () =>
      HttpResponse.json({
        status: 'ok',
        dependencies: { database: 'ok', redis: 'ok', storage: 'ok' },
      }),
    ),
  ];
}

async function signIn(identifier: string, password: string) {
  const user = userEvent.setup();
  renderRoutes(routes, { at: '/login' });
  await user.type(await screen.findByLabelText(/^E-mail ou téléphone/), identifier);
  await user.type(screen.getByLabelText(/^Mot de passe/), password);
  await user.click(screen.getByRole('button', { name: 'Se connecter' }));
  return user;
}

describe('Connexion au back-office (DAT §10, décision n° 48)', () => {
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

    await user.type(screen.getByLabelText(/^E-mail ou téléphone/), 'amira@droppex.com');
    await waitFor(() => expect(screen.getAllByText('Champ obligatoire')).toHaveLength(1));
  });

  it('identifiants refusés : message traduit depuis le code du serveur, mot de passe vidé', async () => {
    server.use(http.post(api('/auth/login'), () => problem(401, 'AUTH_INVALID_CREDENTIALS')));
    await signIn('amira@droppex.com', 'mauvais');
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
      ...shellHandlers(),
    );
    const user = await signIn('amira@droppex.com', 'Admin123??');

    expect(
      await screen.findByText('Saisir le code envoyé à a***@droppex.com.'),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText('Code reçu'), '123456');

    expect(await screen.findByRole('heading', { name: 'Tableau de bord' })).toBeInTheDocument();
    expect(verifiedWith).toEqual({ challengeToken: 'challenge-1', code: '123456' });
    expect(sessionState()).toMatchObject({ status: 'authenticated', accessToken: 'access-1' });
  });

  it('décision n° 52 : le serveur refuse un compte hors personnel annoncé par X-Droppex-Client', async () => {
    let client: string | null = null;
    server.use(
      http.post(api('/auth/login'), ({ request }) => {
        client = request.headers.get('X-Droppex-Client');
        return problem(403, 'AUTH_STAFF_ONLY');
      }),
    );
    await signIn('livreur@droppex.com', 'Admin123??');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Espace réservé au personnel Droppex',
    );
    expect(client).toBe('backoffice');
    expect(sessionState()).toMatchObject({ status: 'anonymous', accessToken: null });
  });

  it('décision n° 52, deuxième contrôle : un profil hors personnel est refusé et sa session fermée', async () => {
    let loggedOut = false;
    server.use(
      http.post(api('/auth/login'), () =>
        HttpResponse.json({
          status: 'AUTHENTICATED',
          accessToken: 'access-driver',
          expiresIn: 900,
        }),
      ),
      http.get(api('/me'), () => HttpResponse.json(makeMe({ audience: 'DRIVER' }))),
      http.post(api('/auth/logout'), () => {
        loggedOut = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await signIn('0612@droppex.com', 'Admin123??');

    expect(
      await screen.findByText('Espace réservé au personnel Droppex', {
        selector: '[data-slot="alert-title"]',
      }),
    ).toBeInTheDocument();
    await waitFor(() => expect(loggedOut).toBe(true));
    expect(sessionState()).toMatchObject({
      status: 'anonymous',
      accessToken: null,
      notice: 'STAFF_ONLY',
    });
  });
});
