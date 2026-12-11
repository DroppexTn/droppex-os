import type { Circuit, Delegation, Governorate } from '@droppex/api-client';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { makeMe } from '@/test/fixtures';
import { renderPage } from '@/test/render';
import { api, problem, server } from '@/test/server';
import { DelegationDialog } from './delegation-dialog';
import { GovernorateDialog } from './governorate-dialog';

const GOVERNORATE: Governorate = {
  id: '019a0000-0000-7000-8000-000000000001',
  code: 'SFAX',
  name: 'Sfax',
  delegationCount: 12,
  version: 3,
};

const DELEGATION: Delegation = {
  id: '019a0000-0000-7000-8000-000000000002',
  governorateId: GOVERNORATE.id,
  name: 'Kerkennah',
  centerLat: null,
  centerLng: null,
  defaultCircuitId: null,
  branchId: null,
  version: 4,
};

const CIRCUIT: Circuit = {
  id: '019a0000-0000-7000-8000-000000000003',
  branchId: '019a0000-0000-7000-8000-000000000009',
  code: 'SFX-01',
  name: 'Sfax Nord',
  zone: 'B',
  openDays: [1, 3, 5],
  delegationCount: 1,
  version: 2,
  archivedAt: null,
};

const noop = () => undefined;
const me = () => makeMe({ permissions: { 'geo.referential': 'APPROVE' } });

describe('Décision n° 64 : renommer un gouvernorat', () => {
  it('envoie le nouveau nom nettoyé avec la version, le code reste affiché comme fixe', async () => {
    let sent: unknown;
    server.use(
      http.patch(api('/geo/governorates/SFAX'), async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ ...GOVERNORATE, name: 'Sfax Ville', version: 4 });
      }),
    );
    const user = userEvent.setup();
    renderPage(<GovernorateDialog governorate={GOVERNORATE} onClose={noop} />, { me: me() });

    expect(await screen.findByText(/Le code SFAX ne change pas/)).toBeInTheDocument();
    const name = screen.getByRole('textbox', { name: /Nom du gouvernorat/ });
    await user.clear(name);
    await user.type(name, '  Sfax Ville ');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(sent).toEqual({ version: 3, name: 'Sfax Ville' }));
  });

  it('modifié entre-temps : alerte avec « Recharger »', async () => {
    server.use(http.patch(api('/geo/governorates/SFAX'), () => problem(409, 'VERSION_CONFLICT')));
    const user = userEvent.setup();
    renderPage(<GovernorateDialog governorate={GOVERNORATE} onClose={noop} />, { me: me() });
    const name = await screen.findByRole('textbox', { name: /Nom du gouvernorat/ });
    await user.type(name, ' 2');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByRole('button', { name: 'Recharger' })).toBeInTheDocument();
  });
});

describe('Décisions n° 64 et 65 : fenêtre d’une délégation', () => {
  const withBranches = () => server.use(http.get(api('/branches'), () => HttpResponse.json([])));

  it('envoie seulement le nom changé ; ni délai, ni agence, ni circuit dans la fenêtre', async () => {
    withBranches();
    let sent: unknown;
    server.use(
      http.patch(api(`/geo/delegations/${DELEGATION.id}`), async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ ...DELEGATION, name: 'Îles Kerkennah', version: 5 });
      }),
    );
    const user = userEvent.setup();
    renderPage(<DelegationDialog delegation={DELEGATION} onClose={noop} circuits={[]} />, {
      me: me(),
    });

    const name = await screen.findByRole('textbox', { name: /Nom de la délégation/ });
    expect(screen.queryByText(/Délai de livraison/)).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(
      screen.getByText('Aucun circuit : la délégation n’est rattachée à aucune agence.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Choisir le circuit/ })).toHaveAttribute(
      'href',
      '/circuits',
    );

    await user.clear(name);
    await user.type(name, '  Îles Kerkennah ');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(sent).toEqual({ version: 4, name: 'Îles Kerkennah' }));
  });

  it('montre le circuit et sa zone en lecture seule, avec un lien vers sa fiche', async () => {
    withBranches();
    renderPage(
      <DelegationDialog
        delegation={{ ...DELEGATION, defaultCircuitId: CIRCUIT.id, branchId: CIRCUIT.branchId }}
        onClose={noop}
        circuits={[CIRCUIT]}
      />,
      { me: me() },
    );
    expect(await screen.findByText('Circuit SFX-01 · Sfax Nord')).toBeInTheDocument();
    expect(screen.getByText('Zone B')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Choisir le circuit/ })).toHaveAttribute(
      'href',
      `/circuits/${CIRCUIT.id}`,
    );
  });

  it('nom déjà pris : l’erreur du serveur s’affiche sous le nom', async () => {
    withBranches();
    server.use(
      http.patch(api(`/geo/delegations/${DELEGATION.id}`), () =>
        problem(409, 'DELEGATION_NAME_TAKEN', {
          errors: [{ path: 'name', code: 'DELEGATION_NAME_TAKEN', message: 'pris' }],
        }),
      ),
    );
    const user = userEvent.setup();
    renderPage(<DelegationDialog delegation={DELEGATION} onClose={noop} />, { me: me() });
    const name = await screen.findByRole('textbox', { name: /Nom de la délégation/ });
    await user.clear(name);
    await user.type(name, 'Sakiet Ezzit');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(
      await screen.findByText('Nom déjà utilisé par une autre délégation de ce gouvernorat'),
    ).toBeInTheDocument();
    expect(name).toHaveAttribute('aria-invalid', 'true');
  });
});
