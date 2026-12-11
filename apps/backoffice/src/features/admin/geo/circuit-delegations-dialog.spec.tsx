import type { Circuit, Delegation } from '@droppex/api-client';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { makeMe } from '@/test/fixtures';
import { renderPage } from '@/test/render';
import { api, problem, server } from '@/test/server';
import { CircuitDelegationsDialog } from './circuit-delegations-dialog';

const BRANCH = '019a0000-0000-7000-8000-0000000000b1';
const FOREIGN_BRANCH = '019a0000-0000-7000-8000-0000000000b2';
const GOVERNORATE_ID = '019a0000-0000-7000-8000-0000000000a1';

const circuit = (id: string, code: string, delegationCount = 0): Circuit => ({
  id,
  branchId: BRANCH,
  code,
  name: `Circuit ${code}`,
  zone: 'A',
  openDays: [1, 2, 3, 4, 5, 6],
  delegationCount,
  version: 3,
  archivedAt: null,
});
const MINE = circuit('019a0000-0000-7000-8000-0000000000c1', 'SFX-01', 1);
const OTHER = circuit('019a0000-0000-7000-8000-0000000000c2', 'SFX-02', 1);
const FOREIGN_CIRCUIT = '019a0000-0000-7000-8000-0000000000c3';

const delegation = (
  n: number,
  name: string,
  defaultCircuitId: string | null,
  branchId: string | null,
): Delegation => ({
  id: `019a0000-0000-7000-8000-00000000000${n}`,
  governorateId: GOVERNORATE_ID,
  name,
  centerLat: null,
  centerLng: null,
  defaultCircuitId,
  branchId,
  version: 1,
});
const ALREADY = delegation(1, 'Sfax Ville', MINE.id, BRANCH);
const FREE = delegation(2, 'Kerkennah', null, null);
const MOVABLE = delegation(3, 'Sakiet Ezzit', OTHER.id, BRANCH);
const FOREIGN = delegation(4, 'Thyna', FOREIGN_CIRCUIT, FOREIGN_BRANCH);

function mockApi(onPut: (body: unknown) => Response | Promise<Response>) {
  server.use(
    http.get(api('/geo/governorates'), () =>
      HttpResponse.json([
        { id: GOVERNORATE_ID, code: 'SFAX', name: 'Sfax', delegationCount: 4, version: 1 },
      ]),
    ),
    http.get(api(`/circuits/${MINE.id}/delegations`), () =>
      HttpResponse.json([
        {
          id: ALREADY.id,
          name: ALREADY.name,
          governorateCode: 'SFAX',
          governorateName: 'Sfax',
          version: 1,
        },
      ]),
    ),
    http.get(api('/circuits'), () => HttpResponse.json([MINE, OTHER])),
    http.get(api('/geo/governorates/SFAX/delegations'), () =>
      HttpResponse.json([ALREADY, FREE, MOVABLE, FOREIGN]),
    ),
    http.get(api('/branches'), () =>
      HttpResponse.json([
        {
          id: FOREIGN_BRANCH,
          code: 'TUNIS',
          name: 'Agence Tunis',
          kind: 'AGENCY',
          address: null,
          lat: null,
          lng: null,
          version: 1,
          archivedAt: null,
        },
      ]),
    ),
    http.put(api(`/circuits/${MINE.id}/delegations`), async ({ request }) =>
      onPut(await request.json()),
    ),
  );
}

const me = () => makeMe({ permissions: { 'ops.circuits': 'WRITE' } });

describe('Décision n° 65 : ajouter des délégations à un circuit', () => {
  it('propose le gouvernorat du circuit, marque l’état de chaque délégation et envoie la liste complète', async () => {
    let sent: unknown;
    mockApi((body) => {
      sent = body;
      return HttpResponse.json({ ...MINE, version: 4, delegationCount: 3 });
    });
    const user = userEvent.setup();
    renderPage(<CircuitDelegationsDialog open circuit={MINE} onClose={() => undefined} />, {
      me: me(),
    });

    const list = await screen.findByRole('list', { name: 'Délégations de Sfax' });
    const row = (name: string) => within(list).getByRole('checkbox', { name: new RegExp(name) });
    expect(row('Sfax Ville')).toBeDisabled();
    expect(row('Sfax Ville')).toBeChecked();
    expect(within(list).getByText('Déjà dans ce circuit')).toBeInTheDocument();
    expect(row('Thyna')).toBeDisabled();
    expect(within(list).getByText('Circuit d’une autre agence (Agence Tunis)')).toBeInTheDocument();
    expect(within(list).getByText('Circuit SFX-02 : sera déplacée')).toBeInTheDocument();

    await user.click(row('Kerkennah'));
    await user.click(row('Sakiet Ezzit'));
    expect(screen.getByText('1 délégation changera de circuit.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ajouter 2 délégations' }));
    await waitFor(() =>
      expect(sent).toEqual({
        version: 3,
        delegationIds: [ALREADY.id, FREE.id, MOVABLE.id],
      }),
    );
  });

  it('« Cocher les délégations sans circuit » ne coche que les libres', async () => {
    mockApi(() => HttpResponse.json(MINE));
    const user = userEvent.setup();
    renderPage(<CircuitDelegationsDialog open circuit={MINE} onClose={() => undefined} />, {
      me: me(),
    });
    await user.click(
      await screen.findByRole('button', { name: 'Cocher les délégations sans circuit' }),
    );
    expect(screen.getByText('1 sélectionnée')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /Kerkennah/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /Sakiet Ezzit/ })).not.toBeChecked();
  });

  it('refus du serveur : alerte dans la fenêtre, qui reste ouverte', async () => {
    mockApi(() => problem(422, 'DELEGATION_IN_FOREIGN_CIRCUIT'));
    const user = userEvent.setup();
    renderPage(<CircuitDelegationsDialog open circuit={MINE} onClose={() => undefined} />, {
      me: me(),
    });
    await user.click(await screen.findByRole('checkbox', { name: /Kerkennah/ }));
    await user.click(screen.getByRole('button', { name: 'Ajouter 1 délégation' }));
    expect(
      await screen.findByText('Délégation déjà rattachée au circuit d’une autre agence'),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
