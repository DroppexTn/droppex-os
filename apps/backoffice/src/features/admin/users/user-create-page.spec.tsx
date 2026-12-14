import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { makeMe, makeRole } from '@/test/fixtures';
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
      HttpResponse.json({ minLength: 12, weakMinLength: 6 }),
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
    await user.type(screen.getByLabelText(/^Mot de passe provisoire/), 'Provisoire-2026!');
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
    });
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
    await user.type(screen.getByLabelText(/^Mot de passe provisoire/), 'Provisoire-2026!');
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
    await user.type(screen.getByLabelText(/^Mot de passe provisoire/), 'Provisoire-2026!');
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

describe('Décision n° 60 : mots de passe faibles autorisés sur le compte', () => {
  const fillAccount = async (user: ReturnType<typeof userEvent.setup>, password: string) => {
    await user.type(await screen.findByLabelText(/^Nom affiché/), 'Sami Kefi');
    await user.type(screen.getByLabelText(/^E-mail/), 'sami@droppex.com');
    await user.type(screen.getByLabelText(/^Mot de passe provisoire/), password);
    await user.click(await screen.findByRole('checkbox', { name: /Finance/ }));
  };
  const OPTION = { name: 'Autoriser les mots de passe faibles' };

  it('la case n’apparaît, en ligne, qu’une fois un mot de passe faible tapé', async () => {
    serveLists();
    const user = userEvent.setup();
    renderPage(<UserCreatePage />, { me: ADMIN, path: '/admin/users/new' });
    const field = await screen.findByLabelText(/^Mot de passe provisoire/);
    expect(screen.queryByRole('checkbox', OPTION)).not.toBeInTheDocument();

    await user.type(field, 'Plume-Orange-Quai-42');
    expect(screen.queryByRole('checkbox', OPTION)).not.toBeInTheDocument();

    await user.clear(field);
    await user.type(field, '123456');
    expect(await screen.findByRole('checkbox', OPTION)).not.toBeChecked();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Mot de passe faible : moins de 12 caractères, trop simple. Préférez un mot de passe plus long, avec lettres, chiffres et symboles.',
    );
  });

  it('refus du serveur sans la case : un seul message, dans la carte, focus sur la case', async () => {
    serveLists();
    server.use(
      http.post(api('/admin/users'), () =>
        problem(422, 'PASSWORD_POLICY_VIOLATED', {
          errors: [{ path: 'password', code: 'TOO_SHORT', message: 'TOO_SHORT' }],
        }),
      ),
    );
    const user = userEvent.setup();
    renderPage(<UserCreatePage />, { me: ADMIN, path: '/admin/users/new' });
    await fillAccount(user, '123456');
    await user.click(screen.getByRole('button', { name: 'Créer le compte' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      'Refusé : moins de 12 caractères, trop simple. Choisissez un mot de passe plus complexe : lettres, chiffres et symboles.',
    );
    // Pas de doublon sous le champ
    expect(screen.queryByText(/^Mot de passe trop court/)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/^Mot de passe provisoire/)).not.toHaveAttribute(
      'aria-invalid',
      'true',
    );
    const option = screen.getByRole('checkbox', OPTION);
    expect(option).toHaveFocus();

    await user.click(option);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Accepté pour ce compte');
  });

  it('avec la case : « 123456 » averti en direct, sans blocage, réglage envoyé', async () => {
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
    await fillAccount(user, '123456');
    expect(await screen.findByText(/12 caractères minimum\.$/)).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', OPTION));
    expect(screen.getByText(/6 caractères minimum\.$/)).toBeInTheDocument();
    expect(screen.getByText('Moins sûr')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Mot de passe faible : moins de 12 caractères, trop simple. Accepté pour ce compte, mais facile à deviner.',
    );
    await user.click(screen.getByRole('button', { name: 'Créer le compte' }));

    await screen.findByText('E-mail ou téléphone déjà utilisé par un autre compte');
    expect(sent).toMatchObject({ password: '123456', weakPasswordAllowed: true });
  });
});

describe('Mot de passe provisoire généré', () => {
  it('« Générer un mot de passe » remplit le champ, l’affiche et le copie dans le presse-papiers', async () => {
    serveLists();
    const user = userEvent.setup();
    renderPage(<UserCreatePage />, { me: ADMIN, path: '/admin/users/new' });

    const field = await screen.findByLabelText(/^Mot de passe provisoire/);
    await user.click(screen.getByRole('button', { name: 'Générer un mot de passe' }));

    const password = (field as HTMLInputElement).value;
    expect(password).toHaveLength(16);
    expect(field).toHaveAttribute('type', 'text');
    expect(await navigator.clipboard.readText()).toBe(password);
  });
});
