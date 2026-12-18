import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { allowedNavigation } from '@/app/layouts/navigation';
import { ACCOUNT_ID, makeMe } from '@/test/fixtures';
import { renderPage } from '@/test/render';
import { api, problem, server } from '@/test/server';
import { ShopsRoute } from './shops-page';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

const PRO_ACCOUNT = { id: ACCOUNT_ID, businessName: 'Maison Pro', offer: 'PRO' as const };
const manager = () =>
  makeMe({
    account: PRO_ACCOUNT,
    roles: [{ code: 'PRO_GERANT', name: 'Gérant Pro' }],
    permissions: { 'pro.shops': 'WRITE' },
  });
const accountant = () =>
  makeMe({
    account: PRO_ACCOUNT,
    roles: [{ code: 'PRO_COMPTABLE', name: 'Comptable Pro' }],
    permissions: { 'pro.shops': 'READ' },
  });
const SHOP = {
  id: '88888888-8888-4888-8888-888888888881',
  accountId: ACCOUNT_ID,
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

function serve(shops: unknown[] = [SHOP, BARE]) {
  server.use(
    http.get(api('/sub-accounts'), () => HttpResponse.json(shops)),
    http.get(
      api('/sub-accounts/:id/logo'),
      () => new HttpResponse(PNG, { headers: { 'Content-Type': 'image/png' } }),
    ),
  );
}

const renderShops = (me = manager()) => renderPage(<ShopsRoute />, { me, path: '/shops' });

describe('Mes boutiques (DS-04 §10, décision n° 104)', () => {
  it('le gérant Pro voit ses boutiques avec logo, nom et date, et peut les gérer', async () => {
    serve();
    renderShops();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Mes boutiques' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Maison Amira')).toBeVisible();
    expect(screen.getByText('Déco')).toBeVisible();
    expect(await screen.findByRole('img', { name: 'Logo de Maison Amira' })).toBeInTheDocument();
    expect(screen.getByText(/Sans logo/)).toBeVisible();
    expect(screen.getByText('Pro Sender')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Ajouter une boutique' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Modifier la boutique Déco' })).toBeEnabled();
  });

  it('crée une boutique sans validation : logo envoyé sur /sub-accounts/files puis cité', async () => {
    serve();
    let created: unknown = null;
    server.use(
      // Le corps multipart n'est pas lu : jsdom coupe le flux
      http.post(api('/sub-accounts/files'), () =>
        HttpResponse.json(
          { fileId: 'f1f1f1f1-f1f1-4f1f-8f1f-f1f1f1f1f1f1', mime: 'image/png', size: 4 },
          { status: 201 },
        ),
      ),
      http.post(api('/sub-accounts'), async ({ request }) => {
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

  it('nom déjà pris : l’erreur du serveur est placée sous le champ', async () => {
    serve();
    server.use(
      http.post(api('/sub-accounts'), () =>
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

  it('modifie puis supprime une boutique (PATCH et DELETE avec la version)', async () => {
    serve();
    let patched: unknown = null;
    let deletedUrl = '';
    server.use(
      http.patch(api(`/sub-accounts/${BARE.id}`), async ({ request }) => {
        patched = await request.json();
        return HttpResponse.json({ ...BARE, businessName: 'Déco Plus', version: 2 });
      }),
      http.delete(api(`/sub-accounts/${SHOP.id}`), ({ request }) => {
        deletedUrl = request.url;
        return new HttpResponse(null, { status: 204 });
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
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Supprimer la boutique Maison Amira' }));
    const confirm = await screen.findByRole('alertdialog');
    expect(confirm).toHaveTextContent('Maison Amira');
    await user.click(within(confirm).getByRole('button', { name: 'Supprimer la boutique' }));
    await waitFor(() => expect(deletedUrl).toContain('version=1'));
  });

  it('DS-04 §3.1 ligne 9 : le Comptable lit toutes les boutiques sans les gérer', async () => {
    serve();
    renderShops(accountant());
    expect(await screen.findByText('Maison Amira')).toBeVisible();
    expect(screen.getByText(/en lecture/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Ajouter une boutique' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Modifier la boutique/ })).not.toBeInTheDocument();
  });

  it('DS-03 §1.1 : compte Dropship Lite, page verrouillée 🔒 PRO sans appel à l’API', async () => {
    // Aucun GET /sub-accounts déclaré : un appel ferait échouer le test (onUnhandledRequest)
    renderShops(makeMe());
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Mes boutiques' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Réservé à l’offre Pro Sender')).toBeVisible();
    expect(screen.getByText(/contactez votre commercial Droppex/)).toBeVisible();
    expect(screen.getByText('Dropship Lite')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Retour au tableau de bord' })).toHaveAttribute(
      'href',
      '/',
    );
  });
});

describe('Menu du portail : droits et offre (DAT §10, DS-03 §1.1)', () => {
  const items = (me = makeMe()) =>
    allowedNavigation(me).flatMap((g) => g.items.map((i) => `${i.label}${i.locked ? ' 🔒' : ''}`));

  it('gérant Pro : « Mes boutiques » ouverte ; Lite : verrouillée ; sans compte : cachée', () => {
    expect(items(manager())).toEqual(['home', 'shops']);
    expect(items(makeMe())).toEqual(['home', 'shops 🔒', 'team 🔒']);
    expect(items(makeMe({ account: null }))).toEqual(['home']);
  });
});
