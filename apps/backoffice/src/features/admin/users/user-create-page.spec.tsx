import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { makeMe, makeRole } from '@/test/fixtures';
import { renderPage } from '@/test/render';
import { api, problem, server } from '@/test/server';
import { UserCreatePage } from './user-create-page';

const ADMIN = makeMe({ permissions: { access: 'APPROVE', 'ops.circuits': 'APPROVE' } });
const DISPATCH = makeRole();

function serveLists() {
  server.use(
    http.get(api('/admin/roles'), () => HttpResponse.json([DISPATCH])),
    http.get(api('/branches'), () => HttpResponse.json([])),
  );
}

describe('Décision n° 50 : création d’un compte', () => {
  it('saisie incomplète : erreurs sous les champs, rien n’est envoyé', async () => {
    serveLists();
    const user = userEvent.setup();
    renderPage(<UserCreatePage />, { me: ADMIN, path: '/admin/users/new' });
    await user.click(await screen.findByRole('button', { name: 'Créer le compte' }));

    expect(await screen.findByText('Renseigner un e-mail ou un téléphone')).toBeInTheDocument();
    expect(screen.getAllByText('Champ obligatoire').length).toBeGreaterThan(0);
    expect(screen.getByText('Choisir au moins une agence')).toBeInTheDocument();
  });

  it('erreur du serveur : le message traduit va sous le champ concerné', async () => {
    serveLists();
    let sent: Record<string, unknown> | undefined;
    server.use(
      http.post(api('/admin/users'), async ({ request }) => {
        sent = (await request.json()) as Record<string, unknown>;
        return problem(409, 'USER_IDENTIFIER_TAKEN');
      }),
    );
    const user = userEvent.setup();
    renderPage(<UserCreatePage />, { me: ADMIN, path: '/admin/users/new' });

    await user.type(await screen.findByLabelText(/^Nom affiché/), 'Karim Trabelsi');
    await user.type(screen.getByLabelText(/^E-mail/), 'karim@droppex.com');
    await user.type(screen.getByLabelText(/^Mot de passe provisoire/), 'Provisoire-2026!');
    await user.click(await screen.findByRole('checkbox', { name: /Agent Dispatch/ }));
    await user.click(screen.getByRole('radio', { name: /^Global/ }));
    await user.click(screen.getByRole('button', { name: 'Créer le compte' }));

    expect(
      await screen.findByText('E-mail ou téléphone déjà utilisé par un autre compte'),
    ).toBeInTheDocument();
    expect(sent).toMatchObject({
      audience: 'STAFF',
      displayName: 'Karim Trabelsi',
      email: 'karim@droppex.com',
      roleIds: [DISPATCH.id],
      scopes: [{ scopeType: 'GLOBAL' }],
      mfaPolicy: 'ROLE',
    });
    expect(screen.getByLabelText(/^E-mail/)).toHaveAttribute('aria-invalid', 'true');
  });
});
