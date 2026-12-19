import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeMe } from '@/test/fixtures';
import { renderRoutes } from '@/test/render';
import { api, problem, server } from '@/test/server';
import { ParcelsRoute } from './parcels-page';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

const G1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const D1 = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1';
const BATCH = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';

const parcel = (n: number, extra: Record<string, unknown> = {}) => ({
  id: `77777777-7777-4777-8777-77777777777${n}`,
  ref: `S123456789${n}`,
  state: 'EXCR',
  stateAt: '2026-12-19T08:00:00.000Z',
  recipientName: `Client ${n}`,
  phone1: '98123456',
  governorateId: G1,
  delegationId: D1,
  codMillimes: 120_000,
  deliveryFeeMillimes: 7000,
  insurance: false,
  size: 'P',
  service: 'DELIVERY',
  cartonsCount: 1,
  subAccountId: null,
  labelPrintedAt: null,
  labelPrintCount: 0,
  createdAt: '2026-12-19T08:00:00.000Z',
  version: 1,
  ...extra,
});

const P1 = parcel(1);
// Livraison + échange en 2 cartons : 2 étiquettes S…-n/2 + le talon E… (DS-01 §2, DS-10 §5.2)
const P2 = parcel(2, { service: 'DELIVERY_EXCHANGE', cartonsCount: 2 });
const P3 = parcel(3, { labelPrintedAt: '2026-12-18T13:02:00.000Z', labelPrintCount: 2 });

const batch = (status: string, extra: Record<string, unknown> = {}) => ({
  id: BATCH,
  status,
  format: 'A4_ECO_4',
  parcelCount: 2,
  labelCount: 4,
  pageCount: 1,
  errorCode: status === 'FAILED' ? 'LABEL_RENDER_FAILED' : null,
  createdAt: '2026-12-19T09:00:00.000Z',
  completedAt: status === 'PENDING' ? null : '2026-12-19T09:00:02.000Z',
  ...extra,
});

function serve(onParams?: (params: URLSearchParams) => void) {
  server.use(
    http.get(api('/parcels'), ({ request }) => {
      const params = new URL(request.url).searchParams;
      onParams?.(params);
      const items = params.get('tab') === 'ACTIVE' ? [] : [P1, P2, P3];
      return HttpResponse.json({ items, page: 1, pageSize: 25, total: items.length });
    }),
    http.get(api('/parcels/form-data'), () =>
      HttpResponse.json({
        offer: 'LITE',
        deliveryCostMillimes: 7000,
        mediumSupplementMillimes: 3000,
        largeSupplementMillimes: 6000,
        insuranceFeeMillimes: 10_000,
        goodsTypes: [],
        subAccounts: [],
      }),
    ),
    http.get(api('/geo/governorates'), () =>
      HttpResponse.json([{ id: G1, code: 'SOU', name: 'Sousse', version: 1 }]),
    ),
    http.get(api('/geo/governorates/SOU/delegations'), () =>
      HttpResponse.json([{ id: D1, name: 'Hammam Sousse', governorateId: G1 }]),
    ),
  );
}

const merchant = () => makeMe({ permissions: { parcels: 'APPROVE', labels: 'APPROVE' } });
const confirmateur = () =>
  makeMe({
    roles: [{ code: 'PRO_CONFIRMATEUR', name: 'Confirmateur Pro' }],
    permissions: { parcels: 'WRITE', labels: 'READ' },
  });

const renderParcels = (me = merchant(), at = '/parcels') =>
  renderRoutes([{ path: '/parcels', element: <ParcelsRoute /> }], { me, at });

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Bordereaux depuis la Gestion des colis (DS-03 §5.1, décisions n° 117 à 120)', () => {
  it('DS-03 §5.1 : sélection de deux colis, format 4 par page retenu, lot préparé puis prêt', async () => {
    serve();
    let body: unknown = null;
    let key: string | null = null;
    let polls = 0;
    server.use(
      http.post(api('/labels'), async ({ request }) => {
        body = await request.json();
        key = request.headers.get('Idempotency-Key');
        return HttpResponse.json(batch('PENDING'), { status: 202 });
      }),
      http.get(api('/labels/:id'), () => {
        polls += 1;
        return HttpResponse.json(batch('READY'));
      }),
      http.get(
        api('/labels/:id/pdf'),
        () =>
          new HttpResponse(new Blob(['%PDF-1.7']), {
            headers: { 'Content-Type': 'application/pdf' },
          }),
      ),
    );
    const user = userEvent.setup();
    renderParcels();
    await screen.findAllByText('S1234567891');

    await user.click(
      screen.getAllByRole('checkbox', { name: 'Sélectionner le colis S1234567891' })[0]!,
    );
    await user.click(
      screen.getAllByRole('checkbox', { name: 'Sélectionner le colis S1234567892' })[0]!,
    );
    const bar = screen.getByRole('region', { name: '2 colis sélectionnés' });
    await user.click(within(bar).getByRole('button', { name: 'Imprimer les bordereaux' }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Bordereaux de 2 colis');
    // 1 + (2 cartons + talon E…) = 4 étiquettes ; A4 standard par défaut : 4 pages
    expect(dialog).toHaveTextContent('4 bordereaux · 4 pages A4');
    await user.click(within(dialog).getByRole('radio', { name: /A4 éco · 4/ }));
    expect(dialog).toHaveTextContent('4 bordereaux · 1 page A4');
    await user.click(within(dialog).getByRole('button', { name: 'Préparer les bordereaux' }));

    expect(await within(dialog).findByText('Vos bordereaux sont prêts.')).toBeVisible();
    expect(body).toEqual({ parcelIds: [P1.id, P2.id], format: 'A4_ECO_4' });
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    expect(polls).toBeGreaterThan(0);
    await waitFor(() =>
      expect(within(dialog).getByRole('link', { name: 'Télécharger le PDF' })).toHaveAttribute(
        'download',
        'bordereaux-2026-12-19.pdf',
      ),
    );
    // Le format est retenu pour la prochaine fois
    expect(localStorage.getItem('droppex.portal.labelFormat')).toBe('A4_ECO_4');
  }, 15_000);

  it('décision n° 117 : échec de préparation, message et « Réessayer » avec une nouvelle clé', async () => {
    serve();
    const keys: (string | null)[] = [];
    server.use(
      http.post(api('/labels'), ({ request }) => {
        keys.push(request.headers.get('Idempotency-Key'));
        return HttpResponse.json(batch('PENDING', { parcelCount: 1, labelCount: 1 }), {
          status: 202,
        });
      }),
      http.get(api('/labels/:id'), () => HttpResponse.json(batch('FAILED'))),
    );
    const user = userEvent.setup();
    renderParcels();
    await screen.findAllByText('S1234567891');
    await user.click(
      screen.getAllByRole('button', { name: 'Imprimer le bordereau S1234567891' })[0]!,
    );
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Bordereau du colis S1234567891');
    await user.click(within(dialog).getByRole('button', { name: 'Préparer les bordereaux' }));
    expect(await within(dialog).findByText(/La préparation des bordereaux a échoué/)).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: 'Réessayer' }));
    await waitFor(() => expect(keys).toHaveLength(2));
    expect(keys[0]).not.toBe(keys[1]);
  });

  it('préparation qui tarde (worker arrêté) : la fenêtre le dit, jamais d’attente muette', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serve();
    server.use(
      http.post(api('/labels'), () => HttpResponse.json(batch('PENDING'), { status: 202 })),
      http.get(api('/labels/:id'), () => HttpResponse.json(batch('PENDING'))),
    );
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderParcels();
    await screen.findAllByText('S1234567891');
    await user.click(
      screen.getAllByRole('button', { name: 'Imprimer le bordereau S1234567891' })[0]!,
    );
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Préparer les bordereaux' }));
    expect(await within(dialog).findByText(/Préparation de/)).toBeVisible();
    expect(within(dialog).queryByText(/plus de temps que prévu/)).not.toBeInTheDocument();
    await vi.advanceTimersByTimeAsync(21_000);
    expect(await within(dialog).findByText(/plus de temps que prévu/)).toBeVisible();
    vi.useRealTimers();
  }, 15_000);

  it('refus du serveur (LABEL_BATCH_TOO_LARGE) affiché dans la fenêtre', async () => {
    serve();
    server.use(
      http.post(api('/labels'), () =>
        problem(422, 'LABEL_BATCH_TOO_LARGE', { title: 'Trop de colis pour un seul lot' }),
      ),
    );
    const user = userEvent.setup();
    renderParcels();
    await screen.findAllByText('S1234567891');
    await user.click(
      screen.getAllByRole('button', { name: 'Imprimer le bordereau S1234567891' })[0]!,
    );
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Préparer les bordereaux' }));
    expect(await within(dialog).findByRole('alert')).toBeVisible();
    // On peut encore changer de format et redemander
    expect(within(dialog).getByRole('button', { name: 'Préparer les bordereaux' })).toBeEnabled();
  });

  it('décision n° 119 : pastille « Imprimé » avec date et nombre, filtre « Non imprimés » dans l’adresse', async () => {
    const printed: (string | null)[] = [];
    serve((params) => printed.push(params.get('printed')));
    renderParcels(merchant(), '/parcels?printed=false');
    await screen.findAllByText('S1234567893');
    expect(screen.getAllByText('Imprimé le 18/12/2026 14:02 · 2 fois')[0]).toBeInTheDocument();
    await waitFor(() => expect(printed).toContain('false'));
  });

  it('décision n° 120 : Confirmateur (labels Lecture) sans case ni bouton d’impression', async () => {
    serve();
    renderParcels(confirmateur());
    await screen.findAllByText('S1234567891');
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Imprimer le bordereau S1234567891' }),
    ).not.toBeInTheDocument();
    // Il garde ses actions de brouillon (parcels Édition)
    expect(screen.getAllByRole('link', { name: 'Modifier le colis S1234567891' })[0]).toBeVisible();
  });

  it('sélection de la page : case d’en-tête, puis « Désélectionner » vide la barre', async () => {
    serve();
    const user = userEvent.setup();
    renderParcels();
    await screen.findAllByText('S1234567891');
    await user.click(screen.getByRole('checkbox', { name: 'Sélectionner les colis de la page' }));
    const bar = screen.getByRole('region', { name: '3 colis sélectionnés' });
    await user.click(within(bar).getByRole('button', { name: 'Désélectionner' }));
    expect(screen.queryByRole('region', { name: /sélectionnés/ })).not.toBeInTheDocument();
  });
});
