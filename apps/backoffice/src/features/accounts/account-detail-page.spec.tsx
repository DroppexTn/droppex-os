import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import {
  BRANCH_SOUSSE,
  DELEGATION_BAB_BHAR,
  GOVERNORATE_TUNIS,
  makeAccount,
  makeMe,
} from '@/test/fixtures';
import { renderPage } from '@/test/render';
import { api, problem, server } from '@/test/server';
import { AccountDetailPage } from './account-detail-page';
import { AccountsPage } from './accounts-page';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

const ACCOUNT = makeAccount({
  version: 3,
  pickupAddresses: [
    {
      id: '66666666-6666-4666-8666-666666666666',
      label: null,
      address: 'Rue de Marseille 12',
      delegationId: DELEGATION_BAB_BHAR,
      governorateId: GOVERNORATE_TUNIS,
      version: 1,
    },
  ],
});
const REP_ID = '44444444-4444-4444-8444-444444444444';
const commercial = () => makeMe({ permissions: { accounts: 'WRITE' } });
const director = () => makeMe({ permissions: { accounts: 'APPROVE' } });

function serveAccount(account = ACCOUNT) {
  server.use(
    http.get(api(`/accounts/${account.id}`), () => HttpResponse.json(account)),
    http.get(api(`/accounts/${account.id}/team`), () => HttpResponse.json([])),
    http.get(api('/branches'), () =>
      HttpResponse.json([
        {
          id: BRANCH_SOUSSE,
          code: 'SOU',
          name: 'Sousse',
          kind: 'AGENCY',
          address: null,
          lat: null,
          lng: null,
          archivedAt: null,
          version: 1,
        },
      ]),
    ),
    http.get(api('/geo/governorates'), () =>
      HttpResponse.json([
        { id: GOVERNORATE_TUNIS, code: 'TUN', name: 'Tunis', delegationCount: 1, version: 1 },
      ]),
    ),
    http.get(api('/geo/governorates/TUN/delegations'), () =>
      HttpResponse.json([
        {
          id: DELEGATION_BAB_BHAR,
          governorateId: GOVERNORATE_TUNIS,
          name: 'Bab Bhar',
          branchId: null,
          defaultCircuitId: null,
          centerLat: null,
          centerLng: null,
          version: 1,
        },
      ]),
    ),
    http.get(
      api(`/accounts/${account.id}/documents/:documentId/content`),
      () =>
        new HttpResponse(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), {
          headers: { 'Content-Type': 'image/png' },
        }),
    ),
  );
}

const renderDetail = (me = commercial(), tab = '') =>
  renderPage(<AccountDetailPage />, {
    me,
    path: '/accounts/:id',
    at: `/accounts/${ACCOUNT.id}${tab}`,
  });

describe('Fiche d’un compte client', () => {
  it('modification : seuls les champs changés partent, avec la version lue', async () => {
    serveAccount();
    let body: unknown;
    server.use(
      http.patch(api(`/accounts/${ACCOUNT.id}`), async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ ...ACCOUNT, deliveryCostMillimes: 9_000, version: 4 });
      }),
    );
    const user = userEvent.setup();
    renderDetail();
    const cost = await screen.findByRole('textbox', { name: /Coût de livraison/ });
    expect(cost).toHaveValue('7,000');
    await user.clear(cost);
    await user.type(cost, '9');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() => expect(body).toEqual({ deliveryCostMillimes: 9_000, version: 3 }));
  });

  it('modifié entre-temps : alerte « Recharger » au lieu d’écraser', async () => {
    serveAccount();
    server.use(http.patch(api(`/accounts/${ACCOUNT.id}`), () => problem(409, 'VERSION_CONFLICT')));
    const user = userEvent.setup();
    renderDetail();
    const note = await screen.findByRole('textbox', { name: /Note/ });
    await user.type(note, 'Client fidèle');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));

    expect(await screen.findByRole('button', { name: 'Recharger' })).toBeInTheDocument();
  });

  it('n° 86 : sans Validation, désactiver et supprimer sont grisés dans le menu', async () => {
    serveAccount();
    const user = userEvent.setup();
    renderDetail();
    await user.click(
      await screen.findByRole('button', { name: 'Actions du compte Boutique Amira' }),
    );
    expect(screen.getByRole('menuitem', { name: /Désactiver le compte/ })).toHaveAttribute(
      'data-disabled',
    );
    expect(screen.getByRole('menuitem', { name: /Supprimer le compte/ })).toHaveAttribute(
      'data-disabled',
    );
    // Décision n° 94 : changer l’offre demande aussi Validation
    expect(screen.getByRole('menuitem', { name: /Passer en Pro Sender/ })).toHaveAttribute(
      'data-disabled',
    );
    expect(screen.getByRole('menuitem', { name: /Copier les accès/ })).not.toHaveAttribute(
      'data-disabled',
    );
  });

  it('Décision 98 : compte sans e-mail, accès par e-mail grisés avec la raison', async () => {
    serveAccount({ ...ACCOUNT, email: null });
    const user = userEvent.setup();
    renderDetail();
    await user.click(
      await screen.findByRole('button', { name: 'Actions du compte Boutique Amira' }),
    );
    const byEmail = screen.getByRole('menuitem', { name: /Envoyer les accès par e-mail/ });
    expect(byEmail).toHaveAttribute('data-disabled');
    expect(byEmail).toHaveAccessibleDescription('Aucun e-mail sur ce compte');
    expect(screen.getByRole('menuitem', { name: /Copier les accès/ })).not.toHaveAttribute(
      'data-disabled',
    );
  });

  it('n° 79 : le Directeur Commercial désactive le compte avec sa version', async () => {
    serveAccount();
    let body: unknown;
    server.use(
      http.post(api(`/accounts/${ACCOUNT.id}/disable`), async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ ...ACCOUNT, status: 'DISABLED', version: 4 });
      }),
    );
    const user = userEvent.setup();
    renderDetail(director());
    await user.click(
      await screen.findByRole('button', { name: 'Actions du compte Boutique Amira' }),
    );
    await user.click(screen.getByRole('menuitem', { name: /Désactiver le compte/ }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Désactiver le compte' }));

    await waitFor(() => expect(body).toEqual({ version: 3 }));
    expect(await screen.findByText('Désactivé')).toBeInTheDocument();
  });

  it('n° 94 : le Directeur Commercial passe le compte en Pro avec sa version', async () => {
    serveAccount();
    let body: unknown;
    server.use(
      http.put(api(`/accounts/${ACCOUNT.id}/offer`), async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ ...ACCOUNT, offer: 'PRO', version: 4 });
      }),
    );
    const user = userEvent.setup();
    renderDetail(director());
    await user.click(
      await screen.findByRole('button', { name: 'Actions du compte Boutique Amira' }),
    );
    await user.click(screen.getByRole('menuitem', { name: /Passer en Pro Sender/ }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent(/sessions ouvertes seront fermées/);
    await user.click(within(dialog).getByRole('button', { name: 'Passer en Pro Sender' }));

    await waitFor(() => expect(body).toEqual({ offer: 'PRO', version: 3 }));
    expect(await screen.findAllByText('Pro Sender')).not.toHaveLength(0);
  });

  it('n° 88 : la dernière image de la pièce exigée ne se retire pas', async () => {
    serveAccount();
    renderDetail(commercial(), '?tab=documents');
    const remove = await screen.findByRole('button', { name: 'Retirer CIN 1' });
    expect(remove).toBeDisabled();
    expect(await screen.findByRole('button', { name: 'Voir CIN 1' })).toBeInTheDocument();
  });

  it('hors périmètre : « Compte introuvable »', async () => {
    server.use(http.get(api(`/accounts/${ACCOUNT.id}`), () => problem(404, 'NOT_FOUND')));
    renderDetail();
    expect(await screen.findByText('Compte introuvable')).toBeInTheDocument();
  });
});

describe('Liste des comptes clients', () => {
  it('filtres dans l’adresse ; la ligne ouvre la fiche ; pas de création sans Édition', async () => {
    let query = '';
    server.use(
      http.get(api('/accounts'), ({ request }) => {
        query = new URL(request.url).search;
        return HttpResponse.json({ items: [ACCOUNT], page: 1, pageSize: 25, total: 1 });
      }),
      http.get(api('/branches'), () => HttpResponse.json([])),
    );
    renderPage(<AccountsPage />, {
      me: makeMe({ permissions: { accounts: 'READ' } }),
      path: '/accounts',
      at: '/accounts?status=ACTIVE&offer=LITE',
    });
    expect(
      await screen.findAllByRole('link', { name: 'Ouvrir le compte Boutique Amira' }),
    ).not.toHaveLength(0);
    expect(query).toContain('status=ACTIVE');
    expect(query).toContain('offer=LITE');
    expect(screen.queryByRole('link', { name: /Nouveau compte/ })).not.toBeInTheDocument();
    // Décision n° 93 : sans Validation, on ne voit que ses comptes, pas de filtre « Commercial »
    expect(screen.queryByRole('combobox', { name: 'Commercial' })).not.toBeInTheDocument();
  });

  it('n° 93 : avec Validation, filtre « Commercial » dans l’adresse et colonne du responsable', async () => {
    const queries: string[] = [];
    server.use(
      http.get(api('/accounts'), ({ request }) => {
        queries.push(new URL(request.url).search);
        return HttpResponse.json({
          items: [{ ...ACCOUNT, salesRep: { id: REP_ID, name: 'Karim Sousse' } }],
          page: 1,
          pageSize: 25,
          total: 1,
        });
      }),
      http.get(api('/accounts/sales-reps'), () =>
        HttpResponse.json([
          { id: REP_ID, name: 'Karim Sousse', global: false, branchIds: [BRANCH_SOUSSE] },
        ]),
      ),
      http.get(api('/branches'), () => HttpResponse.json([])),
    );
    const user = userEvent.setup();
    renderPage(<AccountsPage />, {
      me: director(),
      path: '/accounts',
      at: '/accounts?salesRepId=none',
    });

    const filter = await screen.findByRole('combobox', { name: 'Commercial' });
    expect(filter).toHaveTextContent('Sans commercial');
    await waitFor(() => expect(queries.at(-1)).toContain('salesRepId=none'));
    expect((await screen.findAllByText('Karim Sousse')).length).toBeGreaterThan(0);

    await user.click(filter);
    await user.click(await screen.findByRole('option', { name: 'Karim Sousse' }));
    await waitFor(() => expect(queries.at(-1)).toContain(`salesRepId=${REP_ID}`));
  });
});
