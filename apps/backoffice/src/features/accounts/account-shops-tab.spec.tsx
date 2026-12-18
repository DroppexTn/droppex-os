import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { BRANCH_SOUSSE, makeAccount, makeMe } from '@/test/fixtures';
import { renderPage } from '@/test/render';
import { api, server } from '@/test/server';
import { AccountDetailPage } from './account-detail-page';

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

function renderShops(me = makeMe({ permissions: { accounts: 'APPROVE' } }), account = PRO) {
  return renderPage(<AccountDetailPage />, {
    me,
    path: '/accounts/:id',
    at: `/accounts/${account.id}?tab=shops`,
  });
}

describe('Onglet « Boutiques » de la fiche du compte (DS-04 §10, décisions n° 104, 105 et 108)', () => {
  it('liste les boutiques avec logo, nom et date ; l’onglet porte le compte', async () => {
    serve();
    renderShops();
    expect(await screen.findByRole('tab', { name: 'Boutiques (2)' })).toBeInTheDocument();
    expect(await screen.findByText('Maison Amira')).toBeVisible();
    expect(screen.getByText('Déco')).toBeVisible();
    expect(await screen.findByRole('img', { name: 'Logo de Maison Amira' })).toBeInTheDocument();
    expect(screen.getByText(/Sans logo/)).toBeVisible();
  });

  it('décision n° 108 : lecture seule, même en Validation : ni ajout, ni modification, ni suppression', async () => {
    serve();
    renderShops();
    const panel = await screen.findByRole('tabpanel');
    expect(await within(panel).findByText('Maison Amira')).toBeVisible();
    expect(within(panel).queryByRole('button')).not.toBeInTheDocument();
  });

  it('aucune boutique : état vide sans action', async () => {
    serve(PRO, []);
    renderShops();
    expect(await screen.findByText('Aucune boutique')).toBeVisible();
    expect(
      screen.getByText('Les boutiques créées par le gérant depuis le portail apparaîtront ici.'),
    ).toBeVisible();
  });

  it('décision n° 105 : compte Lite, boutiques visibles mais gelées', async () => {
    const lite = makeAccount({ offer: 'LITE' });
    serve(lite, [SHOP]);
    renderShops(undefined, lite);
    expect(await screen.findByText('Compte Dropship Lite : boutiques gelées')).toBeVisible();
    expect(await screen.findByText('Maison Amira')).toBeVisible();
  });
});
