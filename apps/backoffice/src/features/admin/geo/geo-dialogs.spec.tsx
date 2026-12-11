import type { Delegation, Governorate } from '@droppex/api-client';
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
  zoneCount: 12,
  version: 3,
};

const ZONE: Delegation = {
  id: '019a0000-0000-7000-8000-000000000002',
  governorateId: GOVERNORATE.id,
  name: 'Kerkennah',
  centerLat: null,
  centerLng: null,
  branchId: null,
  defaultCircuitId: null,
  delivery: { kind: 'WEEKLY', minHours: null, maxHours: null, perWeek: 0.5, label: null },
  version: 4,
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

describe('Décision n° 64 : nom et délai d’une zone', () => {
  it('reprend les passages toutes les 2 semaines, puis envoie un délai en heures', async () => {
    let sent: unknown;
    server.use(
      http.patch(api(`/geo/delegations/${ZONE.id}`), async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ ...ZONE, version: 5 });
      }),
    );
    const user = userEvent.setup();
    renderPage(<DelegationDialog zone={ZONE} onClose={noop} branches={[]} circuits={[]} />, {
      me: me(),
    });

    expect(await screen.findByRole('textbox', { name: /Nombre de passages/ })).toHaveValue('1');
    expect(screen.getByText('1 passage toutes les 2 semaines')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: /En heures/ }));
    await user.type(screen.getByRole('textbox', { name: /^Minimum/ }), '24');
    await user.type(screen.getByRole('textbox', { name: /^Maximum/ }), '48');
    expect(screen.getByText('24 h à 48 h')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() =>
      expect(sent).toEqual({
        version: 4,
        delivery: { kind: 'HOURS', minHours: 24, maxHours: 48 },
      }),
    );
  });

  it('refuse un maximum inférieur au minimum sous le champ, sans appel', async () => {
    let called = false;
    server.use(
      http.patch(api(`/geo/delegations/${ZONE.id}`), () => {
        called = true;
        return HttpResponse.json(ZONE);
      }),
    );
    const user = userEvent.setup();
    renderPage(<DelegationDialog zone={ZONE} onClose={noop} branches={[]} circuits={[]} />, {
      me: me(),
    });
    await user.click(await screen.findByRole('radio', { name: /En heures/ }));
    await user.type(screen.getByRole('textbox', { name: /^Minimum/ }), '48');
    await user.type(screen.getByRole('textbox', { name: /^Maximum/ }), '24');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByText('Au moins égal au minimum')).toBeInTheDocument();
    expect(called).toBe(false);
  });

  it('nom déjà pris : l’erreur du serveur s’affiche sous le nom', async () => {
    server.use(
      http.patch(api(`/geo/delegations/${ZONE.id}`), () =>
        problem(409, 'DELEGATION_NAME_TAKEN', {
          errors: [{ path: 'name', code: 'DELEGATION_NAME_TAKEN', message: 'pris' }],
        }),
      ),
    );
    const user = userEvent.setup();
    renderPage(<DelegationDialog zone={ZONE} onClose={noop} branches={[]} circuits={[]} />, {
      me: me(),
    });
    const name = await screen.findByRole('textbox', { name: /Nom de la zone/ });
    await user.clear(name);
    await user.type(name, 'Sakiet Ezzit');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(
      await screen.findByText('Nom déjà utilisé par une autre zone de ce gouvernorat'),
    ).toBeInTheDocument();
    expect(name).toHaveAttribute('aria-invalid', 'true');
  });
});
