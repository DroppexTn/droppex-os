import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { allowedNavigation } from '@/app/layouts/navigation';
import { makeMe } from '@/test/fixtures';
import { renderRoutes } from '@/test/render';
import { api, server } from '@/test/server';
import { ParcelsRoute } from './parcels-page';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

const G1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const D1 = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1';

const PARCEL = {
  id: '77777777-7777-4777-8777-777777777771',
  ref: 'S1234567890',
  state: 'EXCR',
  stateAt: '2026-12-19T08:00:00.000Z',
  recipientName: 'Ahmed Ben Ali',
  phone1: '98123456',
  governorateId: G1,
  delegationId: D1,
  codMillimes: 120_000,
  deliveryFeeMillimes: 7000,
  insurance: false,
  size: 'P',
  service: 'DELIVERY',
  subAccountId: null,
  createdAt: '2026-12-19T08:00:00.000Z',
  version: 1,
};

const FORM_DATA = {
  offer: 'LITE',
  deliveryCostMillimes: 7000,
  mediumSupplementMillimes: 3000,
  largeSupplementMillimes: 6000,
  insuranceFeeMillimes: 10_000,
  goodsTypes: [],
  subAccounts: [],
};

function serve(items: unknown[] = [PARCEL], onParams?: (params: URLSearchParams) => void) {
  server.use(
    http.get(api('/parcels'), ({ request }) => {
      const params = new URL(request.url).searchParams;
      onParams?.(params);
      const active = params.get('tab') === 'ACTIVE';
      const page = active ? [] : items;
      return HttpResponse.json({ items: page, page: 1, pageSize: 25, total: page.length });
    }),
    http.get(api('/parcels/form-data'), () => HttpResponse.json(FORM_DATA)),
    http.get(api('/geo/governorates'), () =>
      HttpResponse.json([{ id: G1, code: 'SOU', name: 'Sousse', version: 1 }]),
    ),
    http.get(api('/geo/governorates/SOU/delegations'), () =>
      HttpResponse.json([{ id: D1, name: 'Hammam Sousse', governorateId: G1 }]),
    ),
  );
}

const manager = () => makeMe({ permissions: { parcels: 'APPROVE' } });
const magasinier = () =>
  makeMe({
    roles: [{ code: 'PRO_MAGASINIER', name: 'Magasinier Pro' }],
    permissions: { parcels: 'READ' },
  });
const comptable = () =>
  makeMe({ roles: [{ code: 'PRO_COMPTABLE', name: 'Comptable Pro' }], permissions: {} });

const renderParcels = (me = manager()) =>
  renderRoutes([{ path: '/parcels', element: <ParcelsRoute /> }], { me, at: '/parcels' });

describe('Gestion des colis (DS-03 §5, décision n° 110)', () => {
  it('liste des brouillons : référence, destinataire, délégation, actions nommées (Édition)', async () => {
    serve();
    renderParcels();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Gestion des colis' }),
    ).toBeVisible();
    expect(await screen.findAllByText('S1234567890')).not.toHaveLength(0);
    expect(screen.getAllByText('Ahmed Ben Ali')[0]).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByText('Hammam Sousse')[0]).toBeInTheDocument());
    // Chaque bouton nomme son colis (guide UI/UX)
    expect(screen.getAllByRole('link', { name: 'Modifier le colis S1234567890' })[0]).toBeVisible();
    expect(
      screen.getAllByRole('button', { name: 'Supprimer le colis S1234567890' })[0],
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Créer colis' })).toBeVisible();
  });

  it('suppression : fenêtre de confirmation puis DELETE /parcels/{ref}?version= (décision n° 67)', async () => {
    serve();
    let deleted: string | null = null;
    server.use(
      http.delete(api('/parcels/:ref'), ({ request, params }) => {
        deleted = `${params.ref as string}?version=${new URL(request.url).searchParams.get('version')}`;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    renderParcels();
    await screen.findAllByText('S1234567890');
    await user.click(screen.getAllByRole('button', { name: 'Supprimer le colis S1234567890' })[0]!);
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Supprimer le colis S1234567890 ?');
    expect(dialog).toHaveTextContent('Ahmed Ben Ali');
    await user.click(within(dialog).getByRole('button', { name: 'Supprimer le colis' }));
    await waitFor(() => expect(deleted).toBe('S1234567890?version=1'));
  });

  it('onglet « Colis actifs » : vide avec l’explication du lot 2 (Pick-up)', async () => {
    const tabs: (string | null)[] = [];
    serve([PARCEL], (params) => tabs.push(params.get('tab')));
    const user = userEvent.setup();
    renderParcels();
    await screen.findAllByText('S1234567890');
    await user.click(screen.getByRole('tab', { name: 'Colis actifs' }));
    expect(await screen.findByText('Aucun colis actif')).toBeVisible();
    expect(
      screen.getByText('Les colis entrent ici après la demande de Pick-up (bientôt disponible).'),
    ).toBeVisible();
    await waitFor(() => expect(tabs).toContain('ACTIVE'));
  });

  it('recherche sans résultat : « Aucun colis trouvé » et effacement des filtres, jamais « créer votre premier colis »', async () => {
    serve();
    server.use(
      http.get(api('/parcels'), ({ request }) => {
        const params = new URL(request.url).searchParams;
        const page = params.get('q') ? [] : [PARCEL];
        return HttpResponse.json({ items: page, page: 1, pageSize: 25, total: page.length });
      }),
    );
    const user = userEvent.setup();
    renderRoutes([{ path: '/parcels', element: <ParcelsRoute /> }], {
      me: manager(),
      at: '/parcels?q=zzz',
    });

    expect(await screen.findByText('Aucun colis trouvé')).toBeVisible();
    expect(
      screen.getByText('Aucun colis ne correspond à votre recherche ou à vos filtres.'),
    ).toBeVisible();
    // Pas l'état « premier colis » : ni son titre, ni un second lien « Créer colis »
    expect(screen.queryByText('Aucun colis créé')).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Créer colis' })).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Effacer les filtres' }));
    expect(await screen.findAllByText('S1234567890')).not.toHaveLength(0);
    expect(screen.getByRole('searchbox')).toHaveValue('');
  });

  it('Magasinier (Lecture, DS-04 §3.1) : liste visible, sans « Créer colis » ni action', async () => {
    serve();
    renderParcels(magasinier());
    await screen.findAllByText('S1234567890');
    expect(screen.queryByRole('link', { name: 'Créer colis' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Modifier le colis S1234567890' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Supprimer le colis S1234567890' }),
    ).not.toBeInTheDocument();
  });

  it('Comptable (fonction masquée, DS-04 §3.1) : accès refusé, aucun appel à l’API des colis', async () => {
    let called = false;
    server.use(
      http.get(api('/parcels'), () => {
        called = true;
        return HttpResponse.json({ items: [], page: 1, pageSize: 25, total: 0 });
      }),
    );
    renderParcels(comptable());
    expect(await screen.findByText('Accès refusé')).toBeVisible();
    expect(called).toBe(false);
  });

  it('menu selon les droits (DAT §10) : Créer colis demande Édition, Gestion des colis Lecture', () => {
    const labels = (me: ReturnType<typeof makeMe>) =>
      allowedNavigation(me).flatMap((group) => group.items.map((item) => item.label));
    expect(labels(manager())).toEqual(expect.arrayContaining(['parcelCreate', 'parcels']));
    const readOnly = labels(magasinier());
    expect(readOnly).toContain('parcels');
    expect(readOnly).not.toContain('parcelCreate');
    const hidden = labels(comptable());
    expect(hidden).not.toContain('parcels');
    expect(hidden).not.toContain('parcelCreate');
  });
});
