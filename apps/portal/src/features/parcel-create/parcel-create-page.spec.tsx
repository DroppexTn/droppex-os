import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { makeMe } from '@/test/fixtures';
import { renderRoutes } from '@/test/render';
import { api, server } from '@/test/server';
import { ParcelCreateRoute } from './parcel-create-page';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

const G1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const D1 = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1';
const GT1 = '99999999-9999-4999-8999-999999999991';
const SHOP1 = '88888888-8888-4888-8888-888888888881';

const FORM_DATA = {
  offer: 'LITE',
  deliveryCostMillimes: 7000,
  mediumSupplementMillimes: 3000,
  largeSupplementMillimes: 6000,
  insuranceFeeMillimes: 10_000,
  goodsTypes: [
    { id: GT1, code: 'COSMETIC', nameFr: 'Cosmétique', nameEn: 'Cosmetics', nameAr: 'تجميل' },
  ],
  subAccounts: [],
};

const SAVED_PARCEL = {
  id: '77777777-7777-4777-8777-777777777771',
  ref: 'S1234567890',
  state: 'EXCR',
  version: 1,
};

const merchantLite = () => makeMe({ permissions: { parcels: 'APPROVE' } });

function serve(formData: Record<string, unknown> = FORM_DATA) {
  server.use(
    http.get(api('/parcels/form-data'), () => HttpResponse.json(formData)),
    http.get(api('/geo/governorates'), () =>
      HttpResponse.json([{ id: G1, code: 'SOU', name: 'Sousse', version: 1 }]),
    ),
    http.get(api('/geo/governorates/SOU/delegations'), () =>
      HttpResponse.json([{ id: D1, name: 'Hammam Sousse', governorateId: G1 }]),
    ),
    http.get(api('/recipients/:phone'), () => HttpResponse.json(null)),
  );
}

function renderCreate(me = merchantLite(), at = '/parcels/new') {
  return renderRoutes(
    [
      { path: '/parcels/new', element: <ParcelCreateRoute /> },
      { path: '/parcels/:ref', element: <p>fiche du colis</p> },
    ],
    { me, at },
  );
}

/** Remplit le destinataire par le Smart Paste (DS-03 §4.1), plus simple que les combobox */
async function fillBySmartPaste(user: ReturnType<typeof userEvent.setup>) {
  server.use(
    http.post(api('/parcels/smart-paste'), () =>
      HttpResponse.json({
        phone1: '98123456',
        phone2: null,
        recipientName: 'Ahmed Ben Ali',
        governorateId: G1,
        delegationId: D1,
        addressNote: '12 rue de la plage',
      }),
    ),
  );
  await user.type(
    await screen.findByLabelText('Coller le message du client'),
    'Ahmed Ben Ali 98 123 456 Sousse Hammam Sousse 12 rue de la plage',
  );
  await user.click(screen.getByRole('button', { name: 'Analyser' }));
  await waitFor(() =>
    expect(screen.getByLabelText(/Nom du destinataire/)).toHaveValue('Ahmed Ben Ali'),
  );
}

/** COD + type de marchandise : le reste vient du Smart Paste */
async function fillShipment(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/Contre-remboursement/), '120');
  await user.click(screen.getByRole('combobox', { name: /Type de marchandise/ }));
  await user.click(await screen.findByRole('option', { name: 'Cosmétique' }));
}

describe('Créer colis (DS-03 §4, DS-04 §4.1, décisions n° 110 à 114)', () => {
  it('DS-03 §4.2 : tailles P, M, G seulement (jamais TG), frais TTC recalculés en direct', async () => {
    serve();
    const user = userEvent.setup();
    renderCreate();
    expect(await screen.findByRole('heading', { level: 1, name: 'Créer colis' })).toBeVisible();
    expect(screen.getByRole('radio', { name: /Petit/ })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Moyen/ })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Grand/ })).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /Très grand/ })).not.toBeInTheDocument();

    const fee = screen.getByLabelText<HTMLInputElement>(/Frais de livraison/);
    expect(fee.value).toContain('7,000');
    await user.click(screen.getByRole('radio', { name: /Grand/ }));
    expect(fee.value).toContain('13,000');
  });

  it('compte Lite : la section Pro Sender (boutique, Order ID, créneau) est absente (décision n° 114)', async () => {
    serve();
    renderCreate();
    await screen.findByRole('heading', { level: 1, name: 'Créer colis' });
    expect(screen.queryByText('Options Pro Sender')).not.toBeInTheDocument();
    expect(screen.queryByText('Order ID / SKU')).not.toBeInTheDocument();
  });

  it('compte Pro : boutique, Order ID, ouverture, fragile et créneau proposés', async () => {
    serve({
      ...FORM_DATA,
      offer: 'PRO',
      subAccounts: [{ id: SHOP1, businessName: 'Maison Amira' }],
    });
    renderCreate(makeMe({ permissions: { parcels: 'APPROVE' } }));
    expect(await screen.findByText('Options Pro Sender')).toBeVisible();
    expect(screen.getByRole('combobox', { name: /Boutique/ })).toBeInTheDocument();
    expect(screen.getByLabelText(/Order ID/)).toBeInTheDocument();
    expect(screen.getByText('Ouverture autorisée')).toBeVisible();
    expect(screen.getByText('Fragile')).toBeVisible();
  });

  it('DS-03 §4.2 : la case d’assurance ouvre la fenêtre de confirmation avec le prix', async () => {
    serve();
    const user = userEvent.setup();
    renderCreate();
    await screen.findByRole('heading', { level: 1, name: 'Créer colis' });
    await user.click(screen.getByRole('checkbox', { name: /Assurance Premium/ }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Assurer l’expédition ?');
    expect(dialog).toHaveTextContent(/10,000/);
    await user.click(screen.getByRole('button', { name: 'Confirmer' }));
    await waitFor(() =>
      expect(screen.getByRole('checkbox', { name: /Assurance Premium/ })).toBeChecked(),
    );
  });

  it('DS-04 §4.1.5 : en Livraison + échange, l’article à récupérer est obligatoire', async () => {
    serve();
    const user = userEvent.setup();
    renderCreate();
    await fillBySmartPaste(user);
    await fillShipment(user);
    await user.click(screen.getByRole('radio', { name: /Livraison \+ échange/ }));
    expect(screen.getByLabelText(/Article à récupérer/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Enregistrer$/ }));
    expect(
      await screen.findByText('Nature de l’article à récupérer obligatoire en Livraison + échange'),
    ).toBeVisible();
  });

  it('?service=DELIVERY_EXCHANGE (bouton d’en-tête, DS-03 §3.1) : le service est présélectionné', async () => {
    serve();
    renderCreate(merchantLite(), '/parcels/new?service=DELIVERY_EXCHANGE');
    await screen.findByRole('heading', { level: 1, name: 'Créer colis' });
    expect(screen.getByRole('radio', { name: /Livraison \+ échange/ })).toBeChecked();
    expect(screen.getByLabelText(/Article à récupérer/)).toBeInTheDocument();
  });

  it('DS-03 §3.1 : « Récupération » est visible mais désactivée (AV-18)', async () => {
    serve();
    renderCreate();
    await screen.findByRole('heading', { level: 1, name: 'Créer colis' });
    expect(screen.getByRole('radio', { name: /Récupération/ })).toBeDisabled();
  });

  it('DS-03 §4.2 : l’auto-complétion par téléphone remplit les champs encore vides', async () => {
    serve();
    server.use(
      http.get(api('/recipients/98123456'), () =>
        HttpResponse.json({
          recipientName: 'Salma Trabelsi',
          phone2: null,
          governorateId: G1,
          delegationId: D1,
          addressNote: 'Avenue Habib Bourguiba',
        }),
      ),
    );
    const user = userEvent.setup();
    renderCreate();
    await screen.findByRole('heading', { level: 1, name: 'Créer colis' });
    await user.type(screen.getByLabelText(/Mobile 1/), '98123456');
    await waitFor(() =>
      expect(screen.getByLabelText(/Nom du destinataire/)).toHaveValue('Salma Trabelsi'),
    );
    expect(screen.getByLabelText(/Adresse/)).toHaveValue('Avenue Habib Bourguiba');
  });

  it('création : POST /parcels avec une Idempotency-Key, sans champ Pro en Lite, puis la fiche', async () => {
    serve();
    let captured: { body: Record<string, unknown>; key: string | null } | null = null;
    server.use(
      http.post(api('/parcels'), async ({ request }) => {
        captured = {
          body: (await request.json()) as Record<string, unknown>,
          key: request.headers.get('idempotency-key'),
        };
        return HttpResponse.json(SAVED_PARCEL, { status: 201 });
      }),
    );
    const user = userEvent.setup();
    renderCreate();
    await fillBySmartPaste(user);
    await fillShipment(user);
    await user.click(screen.getByRole('button', { name: /^Enregistrer$/ }));

    expect(await screen.findByText('fiche du colis')).toBeVisible();
    expect(captured).not.toBeNull();
    expect(captured!.key).toMatch(/^[0-9a-f-]{36}$/);
    expect(captured!.body).toMatchObject({
      recipientName: 'Ahmed Ben Ali',
      phone1: '98123456',
      governorateId: G1,
      delegationId: D1,
      codMillimes: 120_000,
      size: 'P',
      service: 'DELIVERY',
      goodsTypeId: GT1,
      fragile: false,
    });
    // Décision n° 114 : un compte Lite n'envoie jamais les champs Pro
    expect(captured!.body).not.toHaveProperty('subAccountId');
    expect(captured!.body).not.toHaveProperty('orderId');
    expect(captured!.body).not.toHaveProperty('timeSlot');
  });

  it('« Enregistrer et créer un autre » : formulaire vidé, service, taille et type gardés', async () => {
    serve();
    server.use(http.post(api('/parcels'), () => HttpResponse.json(SAVED_PARCEL, { status: 201 })));
    const user = userEvent.setup();
    renderCreate();
    await fillBySmartPaste(user);
    await fillShipment(user);
    await user.click(screen.getByRole('radio', { name: /Moyen/ }));
    await user.click(screen.getByRole('button', { name: 'Enregistrer et créer un autre' }));

    // Toujours sur l'écran de création : destinataire vidé, choix d'expédition gardés (cadrage)
    await waitFor(() => expect(screen.getByLabelText(/Nom du destinataire/)).toHaveValue(''));
    expect(screen.queryByText('fiche du colis')).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Mobile 1/)).toHaveValue('');
    expect(screen.getByRole('radio', { name: /Moyen/ })).toBeChecked();
    expect(screen.getByRole('combobox', { name: /Type de marchandise/ })).toHaveTextContent(
      'Cosmétique',
    );
  });

  it('DS-03 §4.2 point 4 : « Enregistrer et imprimer » ouvre les bordereaux du colis, puis la fiche', async () => {
    serve();
    let labelsBody: unknown = null;
    server.use(
      http.post(api('/parcels'), () =>
        HttpResponse.json(
          { ...SAVED_PARCEL, cartonsCount: 1, service: 'DELIVERY' },
          { status: 201 },
        ),
      ),
      http.post(api('/labels'), async ({ request }) => {
        labelsBody = await request.json();
        return HttpResponse.json(
          {
            id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
            status: 'PENDING',
            format: 'A4',
            parcelCount: 1,
            labelCount: 1,
            pageCount: 1,
            errorCode: null,
            createdAt: '2026-12-19T09:00:00.000Z',
            completedAt: null,
          },
          { status: 202 },
        );
      }),
      http.get(api('/labels/:id'), () => HttpResponse.json({ status: 'PENDING' }, { status: 200 })),
    );
    const user = userEvent.setup();
    renderCreate(makeMe({ permissions: { parcels: 'APPROVE', labels: 'APPROVE' } }));
    await fillBySmartPaste(user);
    await fillShipment(user);
    await user.click(screen.getByRole('button', { name: 'Enregistrer et imprimer' }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Bordereau du colis S1234567890');
    await user.click(within(dialog).getByRole('button', { name: 'Préparer les bordereaux' }));
    await waitFor(() => expect(labelsBody).toEqual({ parcelIds: [SAVED_PARCEL.id], format: 'A4' }));
    await user.click(within(dialog).getAllByRole('button', { name: 'Fermer' })[0]!);
    expect(await screen.findByText('fiche du colis')).toBeVisible();
  });

  it('décision n° 120 : sans labels Édition, pas de « Enregistrer et imprimer »', async () => {
    serve();
    renderCreate();
    expect(await screen.findByRole('button', { name: /^Enregistrer$/ })).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Enregistrer et imprimer' }),
    ).not.toBeInTheDocument();
  });

  it('erreur du serveur sous son champ : SUB_ACCOUNT_NOT_FOUND sous la boutique (DAT §8)', async () => {
    serve({
      ...FORM_DATA,
      offer: 'PRO',
      subAccounts: [{ id: SHOP1, businessName: 'Maison Amira' }],
    });
    server.use(
      http.post(api('/parcels'), () =>
        HttpResponse.json(
          {
            type: 'about:blank',
            status: 422,
            code: 'SUB_ACCOUNT_NOT_FOUND',
            title: 'Boutique introuvable',
            errors: [{ path: 'subAccountId', code: 'SUB_ACCOUNT_NOT_FOUND' }],
          },
          { status: 422, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    );
    const user = userEvent.setup();
    renderCreate(makeMe({ permissions: { parcels: 'APPROVE' } }));
    await fillBySmartPaste(user);
    await fillShipment(user);
    await user.click(screen.getByRole('combobox', { name: /Boutique/ }));
    await user.click(await screen.findByRole('option', { name: 'Maison Amira' }));
    await user.click(screen.getByRole('button', { name: /^Enregistrer$/ }));
    expect(await screen.findByText('Boutique introuvable')).toBeVisible();
  });

  it('sans le droit d’édition (Magasinier, DS-04 §3.1) : accès refusé', async () => {
    serve();
    renderCreate(makeMe({ permissions: { parcels: 'READ' } }));
    expect(await screen.findByText('Accès refusé')).toBeVisible();
  });
});
