import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { BRANCH_SOUSSE, makeAccount, makeMe } from '@/test/fixtures';
import { renderPage } from '@/test/render';
import { api, problem, server } from '@/test/server';
import { AccountDetailPage } from './account-detail-page';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

const PRO = makeAccount({ offer: 'PRO', version: 2 });
const SHOP = {
  id: '88888888-8888-4888-8888-888888888881',
  accountId: PRO.id,
  businessName: 'Maison Amira',
  logo: { mime: 'image/png', size: 1024 },
  createdAt: '2026-12-10T08:00:00.000Z',
  updatedAt: '2026-12-10T08:00:00.000Z',
  version: 1,
};
const BARE = {
  ...SHOP,
  id: '88888888-8888-4888-8888-888888888882',
  businessName: 'Déco',
  logo: null,
};
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);

function serve(account = PRO, shops: unknown[] = [SHOP, BARE]) {
  server.use(
    http.get(api(`/accounts/${account.id}`), () => HttpResponse.json(account)),
    http.get(api(`/accounts/${account.id}/sub-accounts`), () => HttpResponse.json(shops)),
    http.get(api(`/accounts/${account.id}/team`), () => HttpResponse.json([])),
    http.get(
      api(`/accounts/${account.id}/sub-accounts/:subId/logo`),
      () => new HttpResponse(PNG, { headers: { 'Content-Type': 'image/png' } }),
    ),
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
    http.get(api('/geo/governorates'), () => HttpResponse.json([])),
    http.get(api(`/accounts/${account.id}/documents/:documentId/content`), () =>
      HttpResponse.json(null),
    ),
  );
}

function renderShops(me = makeMe({ permissions: { accounts: 'WRITE' } }), account = PRO) {
  return renderPage(<AccountDetailPage />, {
    me,
    path: '/accounts/:id',
    at: `/accounts/${account.id}?tab=shops`,
  });
}

describe('Onglet « Boutiques » de la fiche du compte (DS-04 §10, décisions n° 104 et 105)', () => {
  it('liste les boutiques avec logo, nom et date ; l’onglet porte le compte', async () => {
    serve();
    renderShops();
    expect(await screen.findByRole('tab', { name: 'Boutiques (2)' })).toBeInTheDocument();
    expect(await screen.findByText('Maison Amira')).toBeVisible();
    expect(screen.getByText('Déco')).toBeVisible();
    expect(await screen.findByRole('img', { name: 'Logo de Maison Amira' })).toBeInTheDocument();
    expect(screen.getByText(/Sans logo/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Modifier la boutique Maison Amira' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Ajouter une boutique' })).toBeEnabled();
  });

  it('crée une boutique : nom et logo envoyé dès son choix, puis cité par logoFileId', async () => {
    serve();
    let created: unknown = null;
    server.use(
      // Le corps multipart n'est pas lu : jsdom coupe le flux (même choix dans account-create-page.spec)
      http.post(api('/accounts/sub-account-files'), () =>
        HttpResponse.json(
          { fileId: 'f1f1f1f1-f1f1-4f1f-8f1f-f1f1f1f1f1f1', mime: 'image/png', size: 4 },
          { status: 201 },
        ),
      ),
      http.post(api(`/accounts/${PRO.id}/sub-accounts`), async ({ request }) => {
        created = await request.json();
        return HttpResponse.json({ ...SHOP, id: 'new', businessName: 'Nouvelle' }, { status: 201 });
      }),
    );
    const user = userEvent.setup();
    renderShops();
    await user.click(await screen.findByRole('button', { name: 'Ajouter une boutique' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nouvelle boutique' });
    await user.type(within(dialog).getByRole('textbox', { name: /Nom commercial/ }), 'Nouvelle');
    const input = dialog.querySelector<HTMLInputElement>('input[type="file"]')!;
    await user.upload(input, new File(['png'], 'logo.png', { type: 'image/png' }));
    expect(await within(dialog).findByText(/Logo envoyé/)).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: 'Créer la boutique' }));
    await waitFor(() =>
      expect(created).toEqual({
        businessName: 'Nouvelle',
        logoFileId: 'f1f1f1f1-f1f1-4f1f-8f1f-f1f1f1f1f1f1',
      }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('nom déjà pris : l’erreur du serveur est placée sous le champ (SUB_ACCOUNT_NAME_TAKEN)', async () => {
    serve();
    server.use(
      http.post(api(`/accounts/${PRO.id}/sub-accounts`), () =>
        problem(409, 'SUB_ACCOUNT_NAME_TAKEN', {
          errors: [{ path: 'businessName', code: 'SUB_ACCOUNT_NAME_TAKEN', message: 'pris' }],
        }),
      ),
    );
    const user = userEvent.setup();
    renderShops();
    await user.click(await screen.findByRole('button', { name: 'Ajouter une boutique' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(
      within(dialog).getByRole('textbox', { name: /Nom commercial/ }),
      'Maison Amira',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Créer la boutique' }));
    expect(
      await within(dialog).findByText('Une boutique de ce compte porte déjà ce nom'),
    ).toBeVisible();
  });

  it('modifie le nom seul : PATCH avec la version et le nom, sans logoFileId', async () => {
    serve();
    let patched: unknown = null;
    server.use(
      http.patch(api(`/accounts/${PRO.id}/sub-accounts/${BARE.id}`), async ({ request }) => {
        patched = await request.json();
        return HttpResponse.json({ ...BARE, businessName: 'Déco Plus', version: 2 });
      }),
    );
    const user = userEvent.setup();
    renderShops();
    await user.click(await screen.findByRole('button', { name: 'Modifier la boutique Déco' }));
    const dialog = await screen.findByRole('dialog', { name: 'Modifier la boutique' });
    const name = within(dialog).getByRole('textbox', { name: /Nom commercial/ });
    await user.clear(name);
    await user.type(name, 'Déco Plus');
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(patched).toEqual({ version: 1, businessName: 'Déco Plus' }));
  });

  it('supprime une boutique après confirmation (DELETE avec la version)', async () => {
    serve();
    let deletedUrl = '';
    server.use(
      http.delete(api(`/accounts/${PRO.id}/sub-accounts/${SHOP.id}`), ({ request }) => {
        deletedUrl = request.url;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    renderShops();
    await user.click(
      await screen.findByRole('button', { name: 'Supprimer la boutique Maison Amira' }),
    );
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Maison Amira');
    await user.click(within(dialog).getByRole('button', { name: 'Supprimer la boutique' }));
    await waitFor(() => expect(deletedUrl).toContain('version=1'));
  });

  it('décision n° 105 : compte Lite, boutiques visibles mais gelées', async () => {
    const lite = makeAccount({ offer: 'LITE' });
    serve(lite, [SHOP]);
    renderShops(undefined, lite);
    expect(await screen.findByText('Compte Dropship Lite : boutiques gelées')).toBeVisible();
    expect(await screen.findByText('Maison Amira')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Ajouter une boutique' })).toBeDisabled();
    expect(
      screen.queryByRole('button', { name: 'Modifier la boutique Maison Amira' }),
    ).not.toBeInTheDocument();
  });

  it('Lecture seule : ni ajout ni modification', async () => {
    serve();
    renderShops(makeMe({ permissions: { accounts: 'READ' } }));
    expect(await screen.findByText('Maison Amira')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Ajouter une boutique' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Modifier la boutique/ })).not.toBeInTheDocument();
  });
});
