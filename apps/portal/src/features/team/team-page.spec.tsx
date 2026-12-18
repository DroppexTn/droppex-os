import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { allowedNavigation } from '@/app/layouts/navigation';
import { ACCOUNT_ID, makeMe } from '@/test/fixtures';
import { renderRoutes } from '@/test/render';
import { api, problem, server } from '@/test/server';
import { MemberCreateRoute } from './member-create-page';
import { MemberRoute } from './member-page';
import { TeamRoute } from './team-page';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

const PRO_ACCOUNT = { id: ACCOUNT_ID, businessName: 'Maison Pro', offer: 'PRO' as const };
const manager = () =>
  makeMe({
    account: PRO_ACCOUNT,
    roles: [{ code: 'PRO_GERANT', name: 'Gérant Pro' }],
    permissions: { 'pro.shops': 'WRITE', 'pro.team': 'APPROVE' },
  });
const accountant = () =>
  makeMe({
    account: PRO_ACCOUNT,
    roles: [{ code: 'PRO_COMPTABLE', name: 'Comptable Pro' }],
    permissions: { 'pro.shops': 'READ' },
  });

const SHOP_A = {
  id: '88888888-8888-4888-8888-888888888881',
  accountId: ACCOUNT_ID,
  businessName: 'Boutique A',
  logo: null,
  createdAt: '2026-12-10T08:00:00.000Z',
  updatedAt: '2026-12-10T08:00:00.000Z',
  version: 1,
};
const SHOP_B = {
  ...SHOP_A,
  id: '88888888-8888-4888-8888-888888888882',
  businessName: 'Boutique B',
};
const ROLES = [
  {
    id: 'r1r1r1r1-1111-4111-8111-111111111111',
    code: 'PRO_CONFIRMATEUR',
    name: 'Confirmateur',
    assignable: true,
  },
  {
    id: 'r2r2r2r2-2222-4222-8222-222222222222',
    code: 'PRO_MAGASINIER',
    name: 'Magasinier',
    assignable: true,
  },
  {
    id: 'r3r3r3r3-3333-4333-8333-333333333333',
    code: 'PRO_AGENT_SAV',
    name: 'Agent SAV',
    assignable: true,
  },
  {
    id: 'r4r4r4r4-4444-4444-8444-444444444444',
    code: 'PRO_COMPTABLE',
    name: 'Comptable',
    assignable: false,
  },
];
const OWNER = {
  id: '11111111-1111-4111-8111-111111111111',
  displayName: 'Amira Ben Salah',
  email: 'amira@example.tn',
  phone: '+21698450123',
  status: 'ACTIVE' as const,
  locale: 'fr' as const,
  owner: true,
  role: null,
  subAccountIds: [],
  lastLoginAt: '2026-12-18T09:00:00.000Z',
  createdAt: '2026-12-01T08:00:00.000Z',
  version: 3,
};
const AMEL = {
  ...OWNER,
  id: '22222222-2222-4222-8222-222222222222',
  displayName: 'Amel Confirmatrice',
  email: 'amel@example.tn',
  phone: null,
  owner: false,
  role: { id: ROLES[0].id, code: 'PRO_CONFIRMATEUR', name: 'Confirmateur' },
  subAccountIds: [SHOP_A.id],
  lastLoginAt: null,
  version: 1,
};

function serve(members: unknown[] = [AMEL, OWNER]) {
  server.use(
    http.get(api('/team/users'), () => HttpResponse.json(members)),
    http.get(api('/team/roles'), () => HttpResponse.json(ROLES)),
    http.get(api('/sub-accounts'), () => HttpResponse.json([SHOP_A, SHOP_B])),
  );
}

const routes = [
  { path: '/team', element: <TeamRoute /> },
  { path: '/team/new', element: <MemberCreateRoute /> },
  { path: '/team/:id', element: <MemberRoute /> },
  { path: '*', element: <p>autre page</p> },
];
const renderTeam = (me = manager(), at = '/team') => renderRoutes(routes, { me, at });

describe('Mon équipe (DS-04 §3, décision n° 106)', () => {
  it('le gérant Pro voit le propriétaire en tête, puis ses collaborateurs avec profil et boutiques', async () => {
    serve();
    renderTeam();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Mon équipe' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Amel Confirmatrice')).toBeVisible();
    expect(screen.getByText('Propriétaire')).toBeVisible();
    expect(screen.getByText('Confirmateur')).toBeVisible();
    expect(await screen.findByText('Boutique A')).toBeVisible();
    expect(screen.getByText('Jamais connecté')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Ajouter un collaborateur' })).toHaveAttribute(
      'href',
      '/team/new',
    );
    expect(
      screen.getByRole('link', { name: 'Ouvrir la fiche de Amel Confirmatrice' }),
    ).toBeVisible();
    // Le propriétaire n'a pas de fiche à ouvrir
    expect(screen.queryByRole('link', { name: /Amira Ben Salah/ })).not.toBeInTheDocument();
  });

  it('crée un collaborateur affecté à une boutique, accès copiés (DS-04 §3.1 ligne 9, décision n° 102)', async () => {
    serve();
    let created: unknown = null;
    server.use(
      http.post(api('/team/users'), async ({ request }) => {
        created = await request.json();
        return HttpResponse.json(
          {
            ...AMEL,
            id: '33333333-3333-4333-8333-333333333333',
            displayName: 'Nouveau',
            password: 'abc12345',
          },
          { status: 201 },
        );
      }),
      http.get(api('/team/users/33333333-3333-4333-8333-333333333333'), () =>
        HttpResponse.json({
          ...AMEL,
          id: '33333333-3333-4333-8333-333333333333',
          displayName: 'Nouveau',
        }),
      ),
    );
    const user = userEvent.setup();
    renderTeam(manager(), '/team/new');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Nouveau collaborateur' }),
    ).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: /^Nom/ }), 'Nouveau');
    await user.type(screen.getByRole('textbox', { name: /Téléphone/ }), '98 450 999');
    // Sans e-mail, « Envoyer par e-mail » est indisponible : les accès sont copiés
    expect(screen.getByRole('radio', { name: /^Envoyer par e-mail/ })).toBeDisabled();
    await user.click(await screen.findByRole('radio', { name: /^Confirmateur/ }));
    await user.click(await screen.findByRole('checkbox', { name: 'Boutique B' }));
    await user.click(screen.getByRole('button', { name: 'Créer le collaborateur' }));
    await waitFor(() =>
      expect(created).toEqual({
        displayName: 'Nouveau',
        phone: '+21698450999',
        credentialsDelivery: 'COPY',
        roleId: ROLES[0].id,
        subAccountIds: [SHOP_B.id],
      }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Accès de Nouveau' });
    expect(within(dialog).getByRole('textbox')).toHaveDisplayValue(
      /Mot de passe provisoire : abc12345/,
    );
    await user.click(within(dialog).getByRole('button', { name: 'Terminé' }));
    // Puis la fiche du collaborateur créé
    expect(await screen.findByRole('heading', { level: 1, name: 'Nouveau' })).toBeInTheDocument();
  });

  it('profil refusé par le serveur : l’erreur est placée sous le choix du profil', async () => {
    serve();
    server.use(http.post(api('/team/users'), () => problem(422, 'TEAM_ROLE_NOT_ALLOWED')));
    const user = userEvent.setup();
    renderTeam(manager(), '/team/new');
    await user.type(await screen.findByRole('textbox', { name: /^Nom/ }), 'Test');
    await user.type(screen.getByRole('textbox', { name: /E-mail/ }), 'test@example.tn');
    await user.click(await screen.findByRole('radio', { name: /^Comptable/ }));
    expect(screen.getByText('Ce profil voit toutes les boutiques du compte.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Créer le collaborateur' }));
    expect(
      await screen.findByText('Ce profil ne peut pas être attribué à un collaborateur'),
    ).toBeVisible();
  });

  it('fiche : change le profil et les boutiques (PUT access), puis retire le collaborateur (DELETE)', async () => {
    serve();
    let access: unknown = null;
    let deletedUrl = '';
    server.use(
      http.get(api(`/team/users/${AMEL.id}`), () => HttpResponse.json(AMEL)),
      http.put(api(`/team/users/${AMEL.id}/access`), async ({ request }) => {
        access = await request.json();
        return HttpResponse.json({
          ...AMEL,
          role: { ...ROLES[3], assignable: undefined },
          subAccountIds: [],
          version: 2,
        });
      }),
      http.delete(api(`/team/users/${AMEL.id}`), ({ request }) => {
        deletedUrl = request.url;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    renderTeam(manager(), `/team/${AMEL.id}`);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Amel Confirmatrice' }),
    ).toBeInTheDocument();
    expect(await screen.findByRole('checkbox', { name: 'Boutique A' })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: /^Comptable/ }));
    // Comptable : toutes les boutiques, plus de cases
    expect(screen.queryByRole('checkbox', { name: 'Boutique A' })).not.toBeInTheDocument();
    const accessSection = screen
      .getByRole('heading', { level: 2, name: 'Accès' })
      .closest('section')!;
    await user.click(within(accessSection).getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() =>
      expect(access).toEqual({ version: 1, roleId: ROLES[3].id, subAccountIds: [] }),
    );

    await user.click(
      screen.getByRole('button', { name: 'Actions sur le collaborateur Amel Confirmatrice' }),
    );
    await user.click(await screen.findByRole('menuitem', { name: /Retirer de l’équipe/ }));
    const confirm = await screen.findByRole('alertdialog');
    expect(confirm).toHaveTextContent('Amel Confirmatrice');
    await user.click(within(confirm).getByRole('button', { name: 'Retirer le collaborateur' }));
    await waitFor(() => expect(deletedUrl).toContain('version=2'));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Mon équipe' }),
    ).toBeInTheDocument();
  });

  it('décision n° 107 : compte repassé en Lite, équipe lue mais gestion gelée', async () => {
    serve();
    renderTeam(manager());
    // Le gérant garde `pro.team` : la liste s'affiche, sans ajout
    expect(await screen.findByText('Amel Confirmatrice')).toBeVisible();
    serve();
    renderTeam(
      makeMe({
        account: { ...PRO_ACCOUNT, offer: 'LITE' },
        roles: [{ code: 'PRO_GERANT', name: 'Gérant Pro' }],
        permissions: { 'pro.shops': 'WRITE', 'pro.team': 'APPROVE' },
      }),
    );
    expect(await screen.findByText('Gestion de l’équipe gelée')).toBeVisible();
    expect(
      screen.queryByRole('link', { name: 'Ajouter un collaborateur' }),
    ).not.toBeInTheDocument();
  });

  it('DS-03 §9.2 : compte Dropship Lite, « Mon équipe » verrouillée 🔒 PRO sans appel à l’API', async () => {
    renderTeam(makeMe());
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Mon équipe' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Réservé à l’offre Pro Sender')).toBeVisible();
    expect(screen.getByText('Dropship Lite')).toBeVisible();
  });
});

describe('Menu du portail : équipe selon droits et offre (DAT §10, DS-03 §1.1)', () => {
  const items = (me = makeMe()) =>
    allowedNavigation(me).flatMap((g) => g.items.map((i) => `${i.label}${i.locked ? ' 🔒' : ''}`));

  it('gérant Pro : « Mon équipe » ouverte ; Comptable : cachée ; Lite : verrouillée', () => {
    expect(items(manager())).toEqual(['home', 'shops', 'team']);
    expect(items(accountant())).toEqual(['home', 'shops']);
    expect(items(makeMe())).toEqual(['home', 'shops 🔒', 'team 🔒']);
  });
});
