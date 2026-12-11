import type { Circuit, PermissionMap } from '@droppex/api-client';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { makeMe } from '@/test/fixtures';
import { renderPage } from '@/test/render';
import { api, server } from '@/test/server';
import { CircuitPage } from './circuit-page';

const BRANCH = '019a0000-0000-7000-8000-0000000000b1';
const CIRCUIT: Circuit = {
  id: '019a0000-0000-7000-8000-0000000000c1',
  branchId: BRANCH,
  code: 'SOU-02',
  name: 'Sousse 02',
  zone: 'B',
  openDays: [1, 2, 3],
  delegationCount: 2,
  version: 3,
  archivedAt: null,
};
const GOUBELLAT = {
  id: '019a0000-0000-7000-8000-000000000001',
  name: 'Goubellat',
  governorateCode: 'BEJA',
  governorateName: 'Béja',
  version: 1,
};
const TESTOUR = { ...GOUBELLAT, id: '019a0000-0000-7000-8000-000000000002', name: 'Testour' };

function mockApi(puts: unknown[]) {
  server.use(
    http.get(api(`/circuits/${CIRCUIT.id}`), () => HttpResponse.json(CIRCUIT)),
    http.get(api(`/circuits/${CIRCUIT.id}/delegations`), () =>
      HttpResponse.json([GOUBELLAT, TESTOUR]),
    ),
    http.get(api('/branches'), () =>
      HttpResponse.json([
        {
          id: BRANCH,
          code: 'SOUSSE',
          name: 'Agence Sousse',
          kind: 'AGENCY',
          address: null,
          lat: null,
          lng: null,
          version: 1,
          archivedAt: null,
        },
      ]),
    ),
    http.put(api(`/circuits/${CIRCUIT.id}/delegations`), async ({ request }) => {
      puts.push(await request.json());
      return HttpResponse.json({ ...CIRCUIT, version: 4, delegationCount: 1 });
    }),
  );
}

const render = (permissions: PermissionMap) =>
  renderPage(<CircuitPage />, {
    me: makeMe({ permissions }),
    path: '/circuits/:id',
    at: `/circuits/${CIRCUIT.id}`,
  });

describe('Fiche circuit (DS-08 §5.1)', () => {
  it('regroupe Modifier et Archiver dans le menu Actions', async () => {
    mockApi([]);
    const user = userEvent.setup();
    render({ 'ops.circuits': 'APPROVE' });

    await user.click(await screen.findByRole('button', { name: 'Actions du circuit SOU-02' }));
    expect(screen.getByRole('menuitem', { name: 'Modifier le circuit' })).toBeEnabled();
    await user.click(screen.getByRole('menuitem', { name: 'Archiver le circuit' }));
    const confirm = await screen.findByRole('alertdialog');
    expect(confirm).toHaveTextContent('SOU-02');
  });

  it('sans le niveau Validation, Archiver est désactivé et dit pourquoi', async () => {
    mockApi([]);
    const user = userEvent.setup();
    render({ 'ops.circuits': 'WRITE' });

    await user.click(await screen.findByRole('button', { name: 'Actions du circuit SOU-02' }));
    const archive = screen.getByRole('menuitem', { name: 'Archiver le circuit' });
    expect(archive).toHaveAttribute('aria-disabled', 'true');
    expect(archive).toHaveAccessibleDescription('Demande le droit « Circuits » en validation');
  });

  it('Décision n° 65 : retirer une délégation demande une confirmation', async () => {
    const puts: unknown[] = [];
    mockApi(puts);
    const user = userEvent.setup();
    render({ 'ops.circuits': 'WRITE' });

    const [remove] = await screen.findAllByRole('button', {
      name: 'Retirer la délégation Goubellat',
    });
    await user.click(remove!);
    let confirm = await screen.findByRole('alertdialog', {
      name: 'Retirer Goubellat du circuit ?',
    });
    expect(confirm).toHaveTextContent('Goubellat (Béja)');
    await user.click(within(confirm).getByRole('button', { name: 'Annuler' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(puts).toEqual([]);

    await user.click(remove!);
    confirm = await screen.findByRole('alertdialog');
    await user.click(within(confirm).getByRole('button', { name: 'Retirer' }));
    await waitFor(() => expect(puts).toEqual([{ version: 3, delegationIds: [TESTOUR.id] }]));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  });
});
