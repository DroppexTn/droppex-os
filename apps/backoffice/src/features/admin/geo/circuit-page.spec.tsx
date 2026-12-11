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
  it('Décision n° 69 : Modifier puis Supprimer, confirmée par le code, DELETE avec la version', async () => {
    mockApi([]);
    let query = '';
    server.use(
      http.delete(api(`/circuits/${CIRCUIT.id}`), ({ request }) => {
        query = new URL(request.url).search;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    const { router } = render({ 'ops.circuits': 'APPROVE' });

    await user.click(await screen.findByRole('button', { name: 'Actions du circuit SOU-02' }));
    expect(screen.getByRole('menuitem', { name: /Modifier le circuit/ })).toBeEnabled();
    await user.click(screen.getByRole('menuitem', { name: /Supprimer le circuit/ }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Supprimer ce circuit ?' });
    expect(dialog).toHaveTextContent('SOU-02');
    expect(dialog).toHaveTextContent('Ses 2 délégations passeront « Sans circuit »');
    const confirm = within(dialog).getByRole('button', { name: 'Supprimer le circuit' });
    expect(confirm).toBeDisabled();
    const code = within(dialog).getByTestId('delete-code').textContent!;
    await user.type(within(dialog).getByRole('textbox', { name: 'Code de confirmation' }), code);
    await user.click(confirm);
    await waitFor(() => expect(query).toBe('?version=3'));
    await waitFor(() => expect(router.state.location.pathname).toBe('/circuits'));
  });

  it('sans le niveau Validation, Supprimer est désactivé et dit pourquoi', async () => {
    mockApi([]);
    const user = userEvent.setup();
    render({ 'ops.circuits': 'WRITE' });

    await user.click(await screen.findByRole('button', { name: 'Actions du circuit SOU-02' }));
    const remove = screen.getByRole('menuitem', { name: /Supprimer le circuit/ });
    expect(remove).toHaveAttribute('aria-disabled', 'true');
    expect(remove).toHaveAccessibleDescription('Demande le droit « Circuits » en validation');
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
