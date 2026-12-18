import { screen } from '@testing-library/react';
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
  logo: null,
  createdAt: '2026-12-10T08:00:00.000Z',
  updatedAt: '2026-12-10T08:00:00.000Z',
  version: 1,
};
const OWNER = {
  id: '11111111-1111-4111-8111-111111111111',
  displayName: 'Amira Ben Salah',
  email: 'amira@example.tn',
  phone: '+21698450123',
  status: 'ACTIVE',
  locale: 'fr',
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
  owner: false,
  role: {
    id: 'r1r1r1r1-1111-4111-8111-111111111111',
    code: 'PRO_CONFIRMATEUR',
    name: 'Confirmateur',
  },
  subAccountIds: [SHOP.id],
  lastLoginAt: null,
  status: 'DISABLED',
};

function serve(account = PRO, members: unknown[] = [OWNER, AMEL]) {
  server.use(
    http.get(api(`/accounts/${account.id}`), () => HttpResponse.json(account)),
    http.get(api(`/accounts/${account.id}/team`), () => HttpResponse.json(members)),
    http.get(api(`/accounts/${account.id}/sub-accounts`), () => HttpResponse.json([SHOP])),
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

function renderTeam(account = PRO) {
  return renderPage(<AccountDetailPage />, {
    me: makeMe({ permissions: { accounts: 'READ' } }),
    path: '/accounts/:id',
    at: `/accounts/${account.id}?tab=team`,
  });
}

describe('Onglet « Équipe » de la fiche du compte (DS-04 §3, décisions n° 106 et 107)', () => {
  it('liste le propriétaire puis les collaborateurs : profil, état, boutiques, dernière connexion ; sans action', async () => {
    serve();
    renderTeam();
    expect(await screen.findByRole('tab', { name: 'Équipe (1)' })).toBeInTheDocument();
    expect(await screen.findByText('Amira Ben Salah')).toBeVisible();
    expect(screen.getByText('Propriétaire')).toBeVisible();
    expect(screen.getByText('Amel Confirmatrice')).toBeVisible();
    expect(screen.getByText('Confirmateur')).toBeVisible();
    expect(screen.getByText('Désactivé')).toBeVisible();
    expect(await screen.findByText('Maison Amira')).toBeVisible();
    expect(screen.getByText('Jamais connecté')).toBeVisible();
    expect(screen.getByText('Les collaborateurs du compte Pro Sender.')).toBeVisible();
    expect(screen.queryByRole('button', { name: /Ajouter/ })).not.toBeInTheDocument();
  });

  it('compte Lite : équipe conservée, avis « gestion gelée »', async () => {
    const lite = makeAccount({ offer: 'LITE', version: 1 });
    serve(lite, [OWNER, AMEL]);
    renderTeam(lite);
    expect(await screen.findByText('Compte Dropship Lite : équipe gelée')).toBeVisible();
    expect(await screen.findByText('Amel Confirmatrice')).toBeVisible();
  });

  it('sans collaborateur : le propriétaire seul et l’état vide', async () => {
    serve(PRO, [OWNER]);
    renderTeam();
    expect(await screen.findByRole('tab', { name: 'Équipe' })).toBeInTheDocument();
    expect(await screen.findByText('Aucun collaborateur')).toBeVisible();
  });
});
