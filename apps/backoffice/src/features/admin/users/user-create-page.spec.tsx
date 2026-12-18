import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { makeMe, makeRole, makeUser } from '@/test/fixtures';
import { renderPage } from '@/test/render';
import { api, problem, server } from '@/test/server';
import { UserCreatePage } from './user-create-page';

const ADMIN = makeMe({ permissions: { access: 'APPROVE', 'ops.circuits': 'APPROVE' } });
const DISPATCH = makeRole();
const FINANCE = makeRole({
  id: '44444444-4444-4444-8444-444444444444',
  name: 'Finance',
  code: 'FINANCE',
  isSystem: true,
  mfaRequired: true,
  scopeKind: 'GLOBAL',
  permissions: {},
});
const COMMERCIAL = makeRole({
  id: '55555555-5555-4555-8555-555555555555',
  name: 'Commercial',
  code: 'COMMERCIAL',
  isSystem: true,
  scopeKind: 'MULTI_BRANCH',
  permissions: {},
});
const DRIVER = makeRole({
  id: '66666666-6666-4666-8666-666666666666',
  name: 'Livreur',
  code: 'LIVREUR',
  audience: 'DRIVER',
  isSystem: true,
  permissions: {},
});

function serveLists() {
  server.use(
    http.get(api('/admin/roles'), () => HttpResponse.json([DISPATCH, FINANCE, COMMERCIAL, DRIVER])),
    http.get(api('/branches'), () => HttpResponse.json([])),
    http.get(api('/admin/password-policy'), () =>
      HttpResponse.json({ minLength: 8, weakMinLength: 6 }),
    ),
  );
}

describe('Décision n° 50 : création d’un compte', () => {
  it('saisie incomplète : erreurs sous les champs, rien n’est envoyé', async () => {
    serveLists();
    const user = userEvent.setup();
    renderPage(<UserCreatePage />, { me: ADMIN, path: '/admin/users/new' });
    await user.click(await screen.findByRole('button', { name: 'Créer le compte' }));

    // L'un ou l'autre : le message sous l'e-mail et sous le téléphone
    expect(await screen.findAllByText('Renseigner un e-mail ou un téléphone')).toHaveLength(2);
    expect(screen.getAllByText('Champ obligatoire').length).toBeGreaterThan(0);
    // Décision n° 59 : sans rôle, pas encore de périmètre à choisir
    expect(
      screen.getByText('Choisissez d’abord un rôle : il fixe le périmètre du compte.'),
    ).toBeInTheDocument();
  });

  it('erreur du serveur : le message traduit va sous le champ concerné', async () => {
    serveLists();
    let sent: Record<string, unknown> | undefined;
    server.use(
      http.post(api('/admin/users'), async ({ request }) => {
        sent = (await request.json()) as Record<string, unknown>;
        return problem(409, 'USER_IDENTIFIER_TAKEN', {
          errors: [{ path: 'email', code: 'USER_EMAIL_TAKEN', message: 'E-mail déjà utilisé' }],
        });
      }),
    );
    const user = userEvent.setup();
    renderPage(<UserCreatePage />, { me: ADMIN, path: '/admin/users/new' });

    await user.type(await screen.findByLabelText(/^Nom affiché/), 'Karim Trabelsi');
    await user.type(screen.getByLabelText(/^E-mail/), 'karim@droppex.com');
    await user.click(await screen.findByRole('checkbox', { name: /Finance/ }));
    await user.click(screen.getByRole('button', { name: 'Créer le compte' }));

    expect(await screen.findByText('E-mail déjà utilisé par un autre compte')).toBeInTheDocument();
    expect(sent).toMatchObject({
      audience: 'STAFF',
      displayName: 'Karim Trabelsi',
      email: 'karim@droppex.com',
      roleIds: [FINANCE.id],
      scopes: [{ scopeType: 'GLOBAL' }],
      mfaEnabled: true,
      credentialsDelivery: 'EMAIL',
    });
    expect(sent).not.toHaveProperty('password');
    expect(screen.getByLabelText(/^E-mail/)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText(/^Téléphone/)).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('téléphone déjà pris : seul le téléphone passe en rouge et reçoit le focus', async () => {
    serveLists();
    server.use(
      http.post(api('/admin/users'), () =>
        problem(409, 'USER_IDENTIFIER_TAKEN', {
          errors: [{ path: 'phone', code: 'USER_PHONE_TAKEN', message: 'Téléphone déjà utilisé' }],
        }),
      ),
    );
    const user = userEvent.setup();
    renderPage(<UserCreatePage />, { me: ADMIN, path: '/admin/users/new' });

    await user.type(await screen.findByLabelText(/^Nom affiché/), 'Wassim');
    await user.type(screen.getByLabelText(/^Téléphone/), '53877262');
    await user.click(await screen.findByRole('checkbox', { name: /Finance/ }));
    await user.click(screen.getByRole('button', { name: 'Créer le compte' }));

    expect(
      await screen.findByText('Téléphone déjà utilisé par un autre compte'),
    ).toBeInTheDocument();
    const phone = screen.getByLabelText(/^Téléphone/);
    expect(phone).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText(/^E-mail/)).not.toHaveAttribute('aria-invalid', 'true');
    await vi.waitFor(() => expect(phone).toHaveFocus());
  });

  it('envoi incomplet : le focus va au premier champ en erreur dans l’ordre de la page', async () => {
    serveLists();
    const user = userEvent.setup();
    renderPage(<UserCreatePage />, { me: ADMIN, path: '/admin/users/new' });
    await user.type(await screen.findByLabelText(/^E-mail/), 'karim@droppex.com');
    await user.click(screen.getByRole('button', { name: 'Créer le compte' }));

    const displayName = screen.getByLabelText(/^Nom affiché/);
    await vi.waitFor(() => expect(displayName).toHaveFocus());
    expect(displayName).toHaveAttribute('aria-invalid', 'true');
    // Un des deux identifiants suffit : le téléphone n'est pas en erreur
    expect(screen.getByLabelText(/^Téléphone/)).not.toHaveAttribute('aria-invalid', 'true');
  });
});

describe('Décision n° 58 : un livreur est rattaché à une seule agence', () => {
  it('ni global ni plusieurs agences : une seule agence est demandée', async () => {
    serveLists();
    const user = userEvent.setup();
    renderPage(<UserCreatePage />, { me: ADMIN, path: '/admin/users/new' });
    await user.click(await screen.findByRole('radio', { name: /Livreur/ }));
    await user.click(await screen.findByRole('checkbox', { name: /Livreur/ }));

    expect(screen.getByRole('combobox', { name: 'Choisir l’agence' })).toBeInTheDocument();
    expect(
      screen.getByText('Imposé par Livreur. Exactement une agence, choisie pour chaque compte.'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Créer le compte' }));
    expect(await screen.findByText('Choisir une agence')).toBeInTheDocument();
  });
});

describe('Décision n° 55 : 2FA choisie à la création, proposée selon la sensibilité des rôles', () => {
  it('pré-cochée avec un rôle sensible, décochée sans ; un choix explicite est gardé', async () => {
    serveLists();
    const user = userEvent.setup();
    renderPage(<UserCreatePage />, { me: ADMIN, path: '/admin/users/new' });
    const mfa = await screen.findByRole('switch', { name: '2FA activée' });
    expect(mfa).not.toBeChecked();

    await user.click(await screen.findByRole('checkbox', { name: /Finance/ }));
    expect(mfa).toBeChecked();
    expect(screen.getByText('Proposée : un des rôles choisis est sensible.')).toBeInTheDocument();

    await user.click(mfa);
    expect(mfa).not.toBeChecked();
    expect(screen.getByText('Un rôle de ce compte est sensible')).toBeInTheDocument();

    // Le choix fait à la main ne suit plus les rôles
    await user.click(screen.getByRole('checkbox', { name: /Agent Dispatch/ }));
    expect(mfa).not.toBeChecked();
  });

  it('envoie la 2FA affichée', async () => {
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

    await user.type(await screen.findByLabelText(/^Nom affiché/), 'Sana Gharbi');
    await user.type(screen.getByLabelText(/^E-mail/), 'sana@droppex.com');
    await user.click(await screen.findByRole('checkbox', { name: /Finance/ }));
    await user.click(screen.getByRole('button', { name: 'Créer le compte' }));

    await screen.findByText('E-mail ou téléphone déjà utilisé par un autre compte');
    expect(sent).toMatchObject({ roleIds: [FINANCE.id], mfaEnabled: true });
  });
});

describe('Décision n° 59 : périmètre imposé par les rôles', () => {
  it('le type suit les rôles choisis ; le plus large s’applique', async () => {
    serveLists();
    const user = userEvent.setup();
    renderPage(<UserCreatePage />, { me: ADMIN, path: '/admin/users/new' });

    await user.click(await screen.findByRole('checkbox', { name: /Agent Dispatch/ }));
    expect(screen.getByRole('combobox', { name: 'Choisir l’agence' })).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: /Commercial/ }));
    expect(screen.getByRole('combobox', { name: 'Choisir les agences' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'Les rôles choisis n’ont pas le même périmètre : le plus large s’applique (Plusieurs agences).',
      ),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Créer le compte' }));
    expect(await screen.findByText('Choisir au moins une agence')).toBeInTheDocument();
  });

  it('rôle global refusé à un administrateur d’agence', async () => {
    serveLists();
    const user = userEvent.setup();
    const branchAdmin = makeMe({
      permissions: ADMIN.permissions,
      scope: { ...ADMIN.scope, global: false, branchIds: [] },
    });
    renderPage(<UserCreatePage />, { me: branchAdmin, path: '/admin/users/new' });

    await user.click(await screen.findByRole('checkbox', { name: /Finance/ }));
    expect(
      screen.getByText('Ce périmètre est global : seul un administrateur global peut l’attribuer.'),
    ).toBeInTheDocument();
  });
});

describe('Décision n° 102 : accès du compte envoyés par e-mail ou copiés', () => {
  const fill = async (user: ReturnType<typeof userEvent.setup>, identifier: 'email' | 'phone') => {
    await user.type(await screen.findByLabelText(/^Nom affiché/), 'Sami Kefi');
    if (identifier === 'email')
      await user.type(screen.getByLabelText(/^E-mail/), 'sami@droppex.com');
    else await user.type(screen.getByLabelText(/^Téléphone/), '53877262');
    await user.click(await screen.findByRole('checkbox', { name: /Finance/ }));
  };

  it('plus de champ mot de passe ; sans e-mail, l’envoi par e-mail est grisé et la copie retenue', async () => {
    serveLists();
    const user = userEvent.setup();
    renderPage(<UserCreatePage />, { me: ADMIN, path: '/admin/users/new' });
    await screen.findByLabelText(/^Nom affiché/);
    expect(screen.queryByLabelText(/^Mot de passe provisoire/)).not.toBeInTheDocument();

    const email = screen.getByRole('radio', { name: /Envoyer par e-mail/ });
    const copy = screen.getByRole('radio', { name: /Copier les accès/ });
    expect(email).toBeDisabled();
    expect(copy).toBeChecked();
    expect(
      screen.getByText('Ajoutez un e-mail au compte pour envoyer les accès ainsi.'),
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText(/^E-mail/), 'sami@droppex.com');
    expect(email).toBeEnabled();
    expect(email).toBeChecked();
  });

  it('envoi par e-mail : notification avec l’adresse, pas de fenêtre de copie', async () => {
    serveLists();
    let sent: Record<string, unknown> | undefined;
    server.use(
      http.post(api('/admin/users'), async ({ request }) => {
        sent = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json(
          { ...makeUser({ displayName: 'Sami Kefi', email: 'sami@droppex.com' }), password: null },
          { status: 201 },
        );
      }),
      http.get(api('/admin/users/:id'), () => HttpResponse.json(makeUser())),
    );
    const user = userEvent.setup();
    renderPage(<UserCreatePage />, { me: ADMIN, path: '/admin/users/new' });
    await fill(user, 'email');
    await user.click(screen.getByRole('button', { name: 'Créer le compte' }));

    await vi.waitFor(() => expect(sent).toMatchObject({ credentialsDelivery: 'EMAIL' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('copie : le message prêt à envoyer porte le mot de passe renvoyé une seule fois', async () => {
    serveLists();
    let sent: Record<string, unknown> | undefined;
    server.use(
      http.post(api('/admin/users'), async ({ request }) => {
        sent = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json(
          {
            ...makeUser({ displayName: 'Sami Kefi', email: null, phone: '+21653877262' }),
            password: 'k7mz4qpa',
          },
          { status: 201 },
        );
      }),
    );
    const user = userEvent.setup();
    renderPage(<UserCreatePage />, { me: ADMIN, path: '/admin/users/new' });
    await fill(user, 'phone');
    await user.click(screen.getByRole('button', { name: 'Créer le compte' }));

    const dialog = await screen.findByRole('dialog', { name: 'Accès de Sami Kefi' });
    const text = (
      within(dialog).getByRole('textbox', { name: 'Message à envoyer' }) as HTMLTextAreaElement
    ).value;
    expect(text).toContain('Identifiant : 53877262');
    expect(text).toContain('Mot de passe provisoire : k7mz4qpa');
    expect(sent).toMatchObject({ phone: '+21653877262', credentialsDelivery: 'COPY' });
  });

  it('e-mail refusé par le serveur (compte sans adresse) : l’erreur va sous l’e-mail', async () => {
    serveLists();
    server.use(http.post(api('/admin/users'), () => problem(422, 'CREDENTIALS_EMAIL_MISSING')));
    const user = userEvent.setup();
    renderPage(<UserCreatePage />, { me: ADMIN, path: '/admin/users/new' });
    await fill(user, 'email');
    await user.click(screen.getByRole('button', { name: 'Créer le compte' }));

    const email = screen.getByLabelText(/^E-mail/);
    await vi.waitFor(() => expect(email).toHaveAttribute('aria-invalid', 'true'));
  });
});
