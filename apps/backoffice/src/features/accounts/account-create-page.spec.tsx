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
import { AccountCreatePage } from './account-create-page';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

const COMMERCIAL = makeMe({
  permissions: { accounts: 'WRITE' },
  scope: {
    global: false,
    branchIds: [BRANCH_SOUSSE],
    accountIds: [],
    subAccountIds: [],
    officeIds: [],
    warehouseIds: [],
  },
});
const FILE_ID = '88888888-8888-4888-8888-888888888888';

const BRANCH_TUNIS = '77777777-7777-4777-8777-777777777777';
const REP_SOUSSE = '66666666-6666-4666-8666-666666666666';
const REP_TUNIS = '55555555-5555-4555-8555-555555555555';

function branch(id: string, code: string, name: string) {
  return {
    id,
    code,
    name,
    kind: 'AGENCY',
    address: null,
    lat: null,
    lng: null,
    archivedAt: null,
    version: 1,
  };
}

function serveReferential() {
  server.use(
    http.get(api('/branches'), () =>
      HttpResponse.json([
        branch(BRANCH_TUNIS, 'TUNIS', 'Tunis'),
        branch(BRANCH_SOUSSE, 'SOUSSE', 'Sousse'),
      ]),
    ),
    // Décision n° 92 : valeurs proposées par le serveur (paramètres)
    http.get(api('/accounts/defaults'), () =>
      HttpResponse.json({
        branchCode: 'SOUSSE',
        deliveryCostMillimes: 8_000,
        returnCostMillimes: 3_000,
        mediumSupplementMillimes: 3_000,
        largeSupplementMillimes: 6_000,
      }),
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
  );
}

type User = ReturnType<typeof userEvent.setup>;

async function fillRequired(user: User) {
  await user.type(
    await screen.findByRole('textbox', { name: /Nom du propriétaire/ }),
    'Amira Ben Salah',
  );
  await user.type(screen.getByRole('textbox', { name: /Nom commercial/ }), 'Boutique Amira');
  await user.type(screen.getByRole('textbox', { name: /^CIN/ }), '01234567');
  await user.type(screen.getByRole('textbox', { name: /Date de naissance/ }), '01051990');
  await user.type(screen.getByRole('textbox', { name: /Téléphone 1/ }), '98 450 123');
  await user.type(screen.getByRole('textbox', { name: /E-mail/ }), 'amira@example.tn');
  await user.click(screen.getByRole('combobox', { name: /Gouvernorat/ }));
  await user.click(await screen.findByRole('option', { name: /Tunis/ }));
  await user.click(screen.getByRole('combobox', { name: /Délégation/ }));
  await user.click(await screen.findByRole('option', { name: /Bab Bhar/ }));
  await user.type(screen.getByRole('textbox', { name: /^Adresse/ }), 'Rue de Marseille 12');
  // Les coûts proposés (8 DT et 3 DT) sont remplacés
  const delivery = screen.getByRole('textbox', { name: /Coût de livraison/ });
  await waitFor(() => expect(delivery).toHaveValue('8,000'));
  await user.clear(delivery);
  await user.type(delivery, '7,5');
  const returnCost = screen.getByRole('textbox', { name: /Coût de retour/ });
  await user.clear(returnCost);
  await user.type(returnCost, '4');
}

function fileInputs(): HTMLInputElement[] {
  return [...document.querySelectorAll<HTMLInputElement>('input[type="file"]')];
}

// Plusieurs tests remplissent tout le formulaire au clavier (près de 3 s seuls) : marge pour la
// suite complète, où les fichiers tournent en parallèle
describe('DS-07 §6.1 : création d’un compte client', { timeout: 15_000 }, () => {
  it('n° 92 : le calendrier de la date de naissance s’ouvre sur le 01/01/1990, sans rien remplir', async () => {
    serveReferential();
    const user = userEvent.setup();
    renderPage(<AccountCreatePage />, { me: COMMERCIAL, path: '/accounts/new' });
    const birthDate = await screen.findByRole('textbox', { name: /Date de naissance/ });
    expect(birthDate).toHaveValue('');

    await user.click(screen.getByRole('button', { name: 'Choisir dans le calendrier' }));
    const calendar = await screen.findByRole('grid');
    expect(calendar).toHaveAccessibleName(/janvier 1990/i);
    // Le 1er janvier 1990 a le focus : Entrée le choisit
    expect(document.activeElement).toHaveTextContent(/^1$/);
    expect(birthDate).toHaveValue('');
    await user.keyboard('{Enter}');
    expect(birthDate).toHaveValue('01/01/1990');
  });

  it('n° 92 et 99 : Sousse, 8 DT, 3 DT, +3 DT et +6 DT proposés ; réseaux en liste à logos', async () => {
    serveReferential();
    const user = userEvent.setup();
    renderPage(<AccountCreatePage />, {
      me: makeMe({ permissions: { accounts: 'WRITE' } }),
      path: '/accounts/new',
    });

    const branchField = await screen.findByRole('combobox', { name: /Agence/ });
    await waitFor(() => expect(branchField).toHaveTextContent('Sousse'));
    expect(screen.getByRole('textbox', { name: /Coût de livraison/ })).toHaveValue('8,000');
    expect(screen.getByRole('textbox', { name: /Coût de retour/ })).toHaveValue('3,000');
    expect(screen.getByRole('textbox', { name: /Supplément Moyen/ })).toHaveValue('3,000');
    expect(screen.getByRole('textbox', { name: /Supplément Grand/ })).toHaveValue('6,000');
    // Décision n° 99 : plus de taille de colis par défaut
    expect(screen.queryByRole('combobox', { name: /Taille/ })).not.toBeInTheDocument();

    // Premier lien : Facebook ; le second prend le réseau suivant de la liste
    await user.click(screen.getByRole('button', { name: /Ajouter un lien/ }));
    await user.click(screen.getByRole('button', { name: /Ajouter un lien/ }));
    const networks = screen.getAllByRole('combobox', { name: /Réseau/ });
    expect(networks[0]).toHaveTextContent('Facebook');
    expect(networks[1]).toHaveTextContent('Instagram');

    await user.click(networks[1]!);
    await user.click(await screen.findByRole('option', { name: 'TikTok' }));
    expect(networks[1]).toHaveTextContent('TikTok');
    // L'exemple d'adresse suit le réseau choisi
    expect(screen.getAllByRole('textbox', { name: /^Lien/ })[1]).toHaveAttribute(
      'placeholder',
      'https://tiktok.com/@votre-page',
    );
  });

  it('n° 88 : sans image de CIN, l’erreur s’affiche sous la pièce et rien n’est envoyé', async () => {
    serveReferential();
    const create = vi.fn();
    server.use(http.post(api('/accounts'), create));
    const user = userEvent.setup();
    renderPage(<AccountCreatePage />, { me: COMMERCIAL, path: '/accounts/new' });
    await fillRequired(user);
    await user.click(screen.getByRole('button', { name: 'Créer le compte' }));

    expect(await screen.findByText('Ajouter au moins une image de la CIN.')).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();
  });

  it('n° 90 : personne physique sans raison sociale, patente ni zone de patente / RNE', async () => {
    serveReferential();
    const user = userEvent.setup();
    renderPage(<AccountCreatePage />, { me: COMMERCIAL, path: '/accounts/new' });
    await screen.findByRole('textbox', { name: /Nom du propriétaire/ });

    expect(screen.queryByRole('textbox', { name: /Raison sociale/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: /Patente/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Patente ou RNE/ })).not.toBeInTheDocument();
    expect(fileInputs()).toHaveLength(1);

    await user.click(screen.getByRole('radio', { name: /Personne morale/ }));
    expect(screen.getByRole('textbox', { name: /Raison sociale/ })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /Patente/ })).toBeInTheDocument();
    expect(fileInputs()).toHaveLength(2);
  });

  it('DS-07 §3.1 : explication du mode de facturation choisi et nombre de livraisons du Pack Prépayé', async () => {
    serveReferential();
    const user = userEvent.setup();
    renderPage(<AccountCreatePage />, { me: COMMERCIAL, path: '/accounts/new' });
    await screen.findByRole('textbox', { name: /Nom du propriétaire/ });
    const mode = screen.getByRole('combobox', { name: /Mode de facturation/ });
    // L'explication du mode choisi reste écrite sous le champ (lisible au toucher)
    expect(mode).toHaveAccessibleDescription(/déduits à chaque virement du COD/);
    expect(screen.queryByRole('textbox', { name: /Nombre de livraisons/ })).not.toBeInTheDocument();

    await user.click(mode);
    // Pas d'infobulle sur les options de la liste
    await user.hover(await screen.findByRole('option', { name: 'Facturation mensuelle' }));
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    await user.click(screen.getByRole('option', { name: 'Pack prépayé' }));

    expect(mode).toHaveAccessibleDescription(/Livraisons payées d’avance/);
    const balance = screen.getByRole('textbox', { name: /Nombre de livraisons du pack/ });
    await user.click(screen.getByRole('button', { name: 'Créer le compte' }));
    await waitFor(() => expect(balance).toHaveAttribute('aria-invalid', 'true'));
    await user.type(balance, '0');
    await user.click(screen.getByRole('button', { name: 'Créer le compte' }));
    expect(await screen.findByText('Nombre entier de 1 à 100000.')).toBeInTheDocument();
  });

  it('n° 91 : RIB et copie du RIB demandés seulement en virement', async () => {
    serveReferential();
    const user = userEvent.setup();
    renderPage(<AccountCreatePage />, { me: COMMERCIAL, path: '/accounts/new' });
    await screen.findByRole('textbox', { name: /Nom du propriétaire/ });
    expect(screen.queryByRole('textbox', { name: /RIB/ })).not.toBeInTheDocument();
    expect(fileInputs()).toHaveLength(1);

    await user.click(screen.getByRole('combobox', { name: /Reversement du COD/ }));
    await user.click(await screen.findByRole('option', { name: 'Virement bancaire' }));
    expect(screen.getByRole('textbox', { name: /RIB/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Parcourir (RIB)' })).toBeInTheDocument();
    expect(fileInputs()).toHaveLength(2);

    await user.type(screen.getByRole('textbox', { name: /RIB/ }), '1234');
    await user.click(screen.getByRole('button', { name: 'Créer le compte' }));
    expect(await screen.findByText('20 chiffres attendus.')).toBeInTheDocument();
    expect(await screen.findByText('Ajouter au moins une image du RIB.')).toBeInTheDocument();
  });

  it('n° 89 : fichier refusé par le proxy devant l’API (413 en HTML) : message de taille', async () => {
    serveReferential();
    server.use(
      http.post(
        api('/accounts/files'),
        () =>
          new HttpResponse('<html><body>413 Request Entity Too Large</body></html>', {
            status: 413,
            headers: { 'Content-Type': 'text/html' },
          }),
      ),
    );
    const user = userEvent.setup();
    renderPage(<AccountCreatePage />, { me: COMMERCIAL, path: '/accounts/new' });
    await screen.findByRole('textbox', { name: /Nom du propriétaire/ });
    await user.upload(fileInputs()[0]!, new File(['png'], 'cin.png', { type: 'image/png' }));

    expect(await screen.findByText(/^Fichier trop lourd : 20.Mo au plus.$/)).toBeInTheDocument();
    expect(screen.queryByText('Contenu trop volumineux')).not.toBeInTheDocument();
  });

  it('n° 88 : un fichier d’un autre type est refusé avant l’envoi', async () => {
    serveReferential();
    const upload = vi.fn();
    server.use(http.post(api('/accounts/files'), upload));
    const user = userEvent.setup({ applyAccept: false });
    renderPage(<AccountCreatePage />, { me: COMMERCIAL, path: '/accounts/new' });
    await screen.findByRole('textbox', { name: /Nom du propriétaire/ });
    await user.upload(fileInputs()[0]!, new File(['gif'], 'cin.gif', { type: 'image/gif' }));

    expect(
      await screen.findByText('Type refusé : JPEG, PNG, WebP ou PDF seulement.'),
    ).toBeInTheDocument();
    expect(upload).not.toHaveBeenCalled();
  });

  it('crée le compte : image envoyée, coûts en millimes, adresse recopiée, accès copiés une fois', async () => {
    serveReferential();
    let body: Record<string, unknown> = {};
    server.use(
      http.post(api('/accounts/files'), () =>
        HttpResponse.json({ fileId: FILE_ID, mime: 'image/png', size: 3 }, { status: 201 }),
      ),
      http.post(api('/accounts'), async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json(
          { account: makeAccount(), password: 'Provisoire-123' },
          { status: 201 },
        );
      }),
    );
    const user = userEvent.setup();
    renderPage(<AccountCreatePage />, { me: COMMERCIAL, path: '/accounts/new' });
    await fillRequired(user);
    // CIN : première zone de dépôt (pièce exigée d'une personne physique)
    await user.upload(fileInputs()[0]!, new File(['png'], 'cin-recto.png', { type: 'image/png' }));
    expect(await screen.findByText(/Envoyé/)).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /Copier les accès/ }));
    await user.click(screen.getByRole('button', { name: 'Créer le compte' }));

    const dialog = await screen.findByRole('dialog', { name: 'Accès de Boutique Amira' });
    const message = (within(dialog).getByRole('textbox') as HTMLTextAreaElement).value;
    expect(message).toContain('Mot de passe provisoire : Provisoire-123');
    // Décision n° 70 : lien du portail des clients, pas du back-office
    expect(message).toContain('http://localhost:5173/login');
    expect(body).toMatchObject({
      branchId: BRANCH_SOUSSE,
      offer: 'LITE',
      fiscalType: 'INDIVIDUAL',
      cin: '01234567',
      phone1: '+21698450123',
      deliveryCostMillimes: 7_500,
      returnCostMillimes: 4_000,
      // Décision n° 99 : suppléments proposés gardés
      mediumSupplementMillimes: 3_000,
      largeSupplementMillimes: 6_000,
      pickupAddress: { address: 'Rue de Marseille 12', delegationId: DELEGATION_BAB_BHAR },
      documents: [{ kind: 'CIN', fileId: FILE_ID }],
      credentialsDelivery: 'COPY',
      locale: 'fr',
    });
    // Décision n° 93 : le Commercial est rattaché d’office par le serveur
    expect(body).not.toHaveProperty('salesRepId');
  });

  it('Décision 98 : sans e-mail, « Par e-mail » est grisé et les accès sont copiés', async () => {
    serveReferential();
    let body: Record<string, unknown> = {};
    server.use(
      http.post(api('/accounts/files'), () =>
        HttpResponse.json({ fileId: FILE_ID, mime: 'image/png', size: 3 }, { status: 201 }),
      ),
      http.post(api('/accounts'), async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json(
          { account: makeAccount({ email: null }), password: 'Provisoire-123' },
          { status: 201 },
        );
      }),
    );
    const user = userEvent.setup();
    renderPage(<AccountCreatePage />, { me: COMMERCIAL, path: '/accounts/new' });
    await fillRequired(user);
    const email = screen.getByRole('textbox', { name: /E-mail/ });
    // « Par e-mail » choisi par défaut, puis indisponible dès que l’e-mail est vidé
    expect(screen.getByRole('radio', { name: /Envoyer par e-mail/ })).toBeChecked();
    await user.clear(email);
    expect(screen.getByRole('radio', { name: /Envoyer par e-mail/ })).toBeDisabled();
    expect(screen.getByRole('radio', { name: /Copier les accès/ })).toBeChecked();
    expect(screen.getByText(/Ajoutez un e-mail au compte/)).toBeInTheDocument();
    await user.upload(fileInputs()[0]!, new File(['png'], 'cin-recto.png', { type: 'image/png' }));
    expect(await screen.findByText(/Envoyé/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Créer le compte' }));

    const dialog = await screen.findByRole('dialog', { name: 'Accès de Boutique Amira' });
    const message = (within(dialog).getByRole('textbox') as HTMLTextAreaElement).value;
    // Identifiant : le téléphone 1, en 8 chiffres sans indicatif ni espace
    expect(message).toContain('Identifiant : 98450123\n');
    expect(body).toMatchObject({ email: null, credentialsDelivery: 'COPY' });
  });

  it('n° 93 : le Commercial ne choisit pas, il devient le commercial responsable', async () => {
    serveReferential();
    renderPage(<AccountCreatePage />, { me: COMMERCIAL, path: '/accounts/new' });

    const field = await screen.findByRole('textbox', { name: /Commercial responsable/ });
    expect(field).toHaveValue('Amira Ben Salah');
    expect(field).toHaveAttribute('readonly');
    expect(
      screen.getByText('Vous serez le commercial responsable de ce compte.'),
    ).toBeInTheDocument();
  });

  it('n° 93 : avec Validation, le commercial est obligatoire et choisi parmi ceux de l’agence', async () => {
    serveReferential();
    let body: Record<string, unknown> = {};
    server.use(
      http.get(api('/accounts/sales-reps'), () =>
        HttpResponse.json([
          { id: REP_SOUSSE, name: 'Karim Sousse', global: false, branchIds: [BRANCH_SOUSSE] },
          { id: REP_TUNIS, name: 'Leila Tunis', global: false, branchIds: [BRANCH_TUNIS] },
        ]),
      ),
      http.post(api('/accounts/files'), () =>
        HttpResponse.json({ fileId: FILE_ID, mime: 'image/png', size: 3 }, { status: 201 }),
      ),
      http.post(api('/accounts'), async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json(
          { account: makeAccount(), password: 'Provisoire-123' },
          { status: 201 },
        );
      }),
    );
    const user = userEvent.setup();
    renderPage(<AccountCreatePage />, {
      me: makeMe({ permissions: { accounts: 'APPROVE' } }),
      path: '/accounts/new',
    });
    const branchField = await screen.findByRole('combobox', { name: /Agence/ });
    await waitFor(() => expect(branchField).toHaveTextContent('Sousse'));
    await fillRequired(user);
    await user.upload(fileInputs()[0]!, new File(['png'], 'cin.png', { type: 'image/png' }));
    expect(await screen.findByText(/Envoyé/)).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /Copier les accès/ }));
    await user.click(screen.getByRole('button', { name: 'Créer le compte' }));

    expect(await screen.findByText('Choisissez le commercial responsable')).toBeInTheDocument();
    expect(body).toEqual({});

    await user.click(screen.getByRole('combobox', { name: /Commercial responsable/ }));
    expect(await screen.findByRole('option', { name: 'Karim Sousse' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Leila Tunis' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('option', { name: 'Karim Sousse' }));
    await user.click(screen.getByRole('button', { name: 'Créer le compte' }));

    await screen.findByRole('dialog', { name: 'Accès de Boutique Amira' });
    expect(body).toMatchObject({ branchId: BRANCH_SOUSSE, salesRepId: REP_SOUSSE });
  });

  it('DAT §12 : même clé anti-doublon tant que l’issue est inconnue, nouvelle clé après une réponse', async () => {
    serveReferential();
    const keys: (string | null)[] = [];
    const replies = [
      () => problem(503, 'SERVICE_UNAVAILABLE'),
      () => problem(503, 'SERVICE_UNAVAILABLE'),
      () => problem(409, 'USER_IDENTIFIER_TAKEN'),
      () => problem(409, 'USER_IDENTIFIER_TAKEN'),
    ];
    server.use(
      http.post(api('/accounts/files'), () =>
        HttpResponse.json({ fileId: FILE_ID, mime: 'image/png', size: 3 }, { status: 201 }),
      ),
      http.post(api('/accounts'), ({ request }) => {
        keys.push(request.headers.get('Idempotency-Key'));
        return replies[keys.length - 1]!();
      }),
    );
    const user = userEvent.setup();
    renderPage(<AccountCreatePage />, { me: COMMERCIAL, path: '/accounts/new' });
    await fillRequired(user);
    await user.upload(fileInputs()[0]!, new File(['png'], 'cin.png', { type: 'image/png' }));
    await screen.findByText(/Envoyé/);
    for (let sent = 1; sent <= replies.length; sent += 1) {
      await user.click(screen.getByRole('button', { name: 'Créer le compte' }));
      await waitFor(() => expect(keys).toHaveLength(sent));
      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Créer le compte' })).toBeEnabled(),
      );
    }

    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/);
    // Panne : l'action a pu passer, la reprise garde la clé ; après le refus, une nouvelle clé
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).toBe(keys[0]);
    expect(keys[3]).not.toBe(keys[0]);
  });

  it('identifiant déjà pris : l’erreur du serveur va sous le téléphone 1', async () => {
    serveReferential();
    server.use(
      http.post(api('/accounts/files'), () =>
        HttpResponse.json({ fileId: FILE_ID, mime: 'image/png', size: 3 }, { status: 201 }),
      ),
      http.post(api('/accounts'), () =>
        problem(409, 'USER_IDENTIFIER_TAKEN', {
          errors: [{ path: 'phone1', code: 'USER_PHONE_TAKEN', message: 'Téléphone déjà utilisé' }],
        }),
      ),
    );
    const user = userEvent.setup();
    renderPage(<AccountCreatePage />, { me: COMMERCIAL, path: '/accounts/new' });
    await fillRequired(user);
    await user.upload(fileInputs()[0]!, new File(['png'], 'cin.png', { type: 'image/png' }));
    await screen.findByText(/Envoyé/);
    await user.click(screen.getByRole('button', { name: 'Créer le compte' }));

    const phone = screen.getByRole('textbox', { name: /Téléphone 1/ });
    await waitFor(() => expect(phone).toHaveAttribute('aria-invalid', 'true'));
    await waitFor(() => expect(phone).toHaveFocus());
  });
});
