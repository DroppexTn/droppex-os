import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { CATALOGUE, makeMe, makeRole } from '@/test/fixtures';
import { renderPage } from '@/test/render';
import { api, server } from '@/test/server';
import { RoleEditPage } from './role-page';

const ADMIN = makeMe({
  permissions: {
    access: 'APPROVE',
    'geo.referential': 'APPROVE',
    'ops.circuits': 'APPROVE',
    'ops.dock': 'APPROVE',
  },
});

function serveRole(role: ReturnType<typeof makeRole>) {
  server.use(
    http.get(api(`/admin/roles/${role.id}`), () => HttpResponse.json(role)),
    http.get(api('/admin/permissions'), () =>
      HttpResponse.json({ features: CATALOGUE, levels: ['HIDDEN', 'READ', 'WRITE', 'APPROVE'] }),
    ),
  );
}

function levelGroup(feature: string) {
  return screen.getByRole('radiogroup', { name: `Niveau pour ${feature}` });
}

describe('Décision n° 50 : matrice des droits d’un rôle', () => {
  it('seul l’écart est envoyé, avec la version lue', async () => {
    const role = makeRole();
    serveRole(role);
    let sent: unknown;
    server.use(
      http.patch(api(`/admin/roles/${role.id}`), async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({
          ...role,
          permissions: { 'ops.circuits': 'APPROVE', 'ops.dock': 'READ' },
          version: 4,
        });
      }),
    );
    const user = userEvent.setup();
    renderPage(<RoleEditPage />, {
      me: ADMIN,
      path: '/admin/roles/:id',
      at: `/admin/roles/${role.id}`,
    });

    await screen.findByRole('heading', { name: 'Agent Dispatch' });
    await user.click(
      within(levelGroup('Circuits (affectation et matrice)')).getByRole('radio', {
        name: 'Validation',
      }),
    );
    await user.click(
      within(levelGroup('Réception quai (EDEP)')).getByRole('radio', { name: 'Lecture' }),
    );
    expect(screen.getByText('2 modifications')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));

    // Nouvelle version reçue : le brouillon repart de zéro
    await waitFor(() => expect(screen.queryByText('2 modifications')).not.toBeInTheDocument());
    expect(sent).toEqual({
      version: 3,
      permissions: { 'ops.circuits': 'APPROVE', 'ops.dock': 'READ' },
    });
  });

  it('garde-fou n° 1 : un niveau au-dessus du sien n’est pas accordable', async () => {
    const role = makeRole({ permissions: {} });
    serveRole(role);
    renderPage(<RoleEditPage />, {
      me: makeMe({ permissions: { access: 'APPROVE', 'ops.circuits': 'WRITE' } }),
      path: '/admin/roles/:id',
      at: `/admin/roles/${role.id}`,
    });
    const circuits = await screen.findByRole('radiogroup', {
      name: 'Niveau pour Circuits (affectation et matrice)',
    });
    expect(within(circuits).getByRole('radio', { name: 'Édition' })).toBeEnabled();
    expect(within(circuits).getByRole('radio', { name: 'Validation' })).toBeDisabled();
  });

  it('ROLE_LOCKED : les droits du Super Admin ne se modifient pas', async () => {
    const role = makeRole({
      name: 'Super Admin',
      code: 'SUPER_ADMIN',
      isSystem: true,
      scopeKind: 'GLOBAL',
      permissions: {
        access: 'APPROVE',
        'geo.referential': 'APPROVE',
        'ops.circuits': 'APPROVE',
        'ops.dock': 'APPROVE',
      },
    });
    serveRole(role);
    renderPage(<RoleEditPage />, {
      me: ADMIN,
      path: '/admin/roles/:id',
      at: `/admin/roles/${role.id}`,
    });

    expect(await screen.findByText('Rôle Super Admin')).toBeInTheDocument();
    // Seuls restent la sensibilité (décision n° 56) et le périmètre (décision n° 59), verrouillés
    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(5);
    radios.forEach((radio) => expect(radio).toBeDisabled());
    expect(screen.getByText('Le rôle Super Admin reste toujours sensible.')).toBeInTheDocument();
    expect(screen.getByText('Le Super Admin est toujours global.')).toBeInTheDocument();
    // Rôle livré : jamais supprimé
    expect(screen.queryByRole('button', { name: /Supprimer le rôle/ })).not.toBeInTheDocument();
  });
});

describe('Décision n° 56 : sensibilité réglée sur le rôle', () => {
  it('passer en Sensible : avertit que les titulaires gardent leur 2FA, envoie seulement la sensibilité', async () => {
    const role = makeRole({ holders: 2 });
    serveRole(role);
    let sent: unknown;
    server.use(
      http.patch(api(`/admin/roles/${role.id}`), async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ ...role, mfaRequired: true, version: 4 });
      }),
    );
    const user = userEvent.setup();
    renderPage(<RoleEditPage />, {
      me: ADMIN,
      path: '/admin/roles/:id',
      at: `/admin/roles/${role.id}`,
    });

    const standard = await screen.findByRole('radio', { name: /^Standard/ });
    expect(standard).toBeChecked();
    await user.click(screen.getByRole('radio', { name: /^Sensible/ }));
    expect(
      screen.getByText(
        'Les 2 comptes titulaires gardent leur 2FA actuelle : elle se règle sur chaque compte.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('1 modification')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() => expect(sent).toEqual({ version: 3, mfaRequired: true }));
  });
});

describe('Décision n° 59 : périmètre imposé par le rôle', () => {
  it('le type choisi est envoyé seul ; les titulaires gardent leur périmètre', async () => {
    const role = makeRole({ holders: 4 });
    serveRole(role);
    let sent: unknown;
    server.use(
      http.patch(api(`/admin/roles/${role.id}`), async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ ...role, scopeKind: 'MULTI_BRANCH', version: 4 });
      }),
    );
    const user = userEvent.setup();
    renderPage(<RoleEditPage />, {
      me: ADMIN,
      path: '/admin/roles/:id',
      at: `/admin/roles/${role.id}`,
    });

    expect(await screen.findByRole('radio', { name: /^Une seule agence/ })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: /^Plusieurs agences/ }));
    expect(
      screen.getByText(/Les 4 comptes titulaires gardent leur périmètre actuel/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() => expect(sent).toEqual({ version: 3, scopeKind: 'MULTI_BRANCH' }));
  });

  it('rôle de livreur : toujours une seule agence', async () => {
    const role = makeRole({ audience: 'DRIVER', name: 'Livreur' });
    serveRole(role);
    renderPage(<RoleEditPage />, {
      me: ADMIN,
      path: '/admin/roles/:id',
      at: `/admin/roles/${role.id}`,
    });

    expect(await screen.findByRole('radio', { name: /^Global/ })).toBeDisabled();
    expect(screen.getByText('Un livreur est rattaché à une seule agence.')).toBeInTheDocument();
  });
});
