import type { Branch, Circuit } from '@droppex/api-client';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { toast } from 'sonner';
import { describe, expect, it, vi } from 'vitest';
import { BRANCH_SOUSSE, makeMe } from '@/test/fixtures';
import { renderPage } from '@/test/render';
import { api, problem, server } from '@/test/server';
import { BranchActionsMenu } from './branch-actions-menu';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

const branch: Branch = {
  id: BRANCH_SOUSSE,
  code: 'NABEUL',
  name: 'Agence Nabeul',
  kind: 'AGENCY',
  address: null,
  lat: null,
  lng: null,
  version: 3,
  archivedAt: null,
};

const circuit = (overrides: Partial<Circuit> = {}): Circuit => ({
  id: crypto.randomUUID(),
  branchId: BRANCH_SOUSSE,
  code: 'NAB-01',
  name: 'Nabeul centre',
  zone: 'A',
  openDays: [1, 2, 3],
  delegationCount: 0,
  version: 1,
  ...overrides,
});

const admin = () =>
  makeMe({ permissions: { 'geo.referential': 'APPROVE', 'ops.circuits': 'READ' } });

function withCircuits(list: Circuit[]) {
  server.use(http.get(api('/circuits'), () => HttpResponse.json(list)));
}

async function openDelete(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Actions de l’agence Agence Nabeul' }));
  await user.click(screen.getByRole('menuitem', { name: /Supprimer l’agence/ }));
  return screen.getByRole('alertdialog', { name: 'Supprimer cette agence ?' });
}

async function typeCode(user: ReturnType<typeof userEvent.setup>, dialog: HTMLElement) {
  const code = within(dialog).getByTestId('delete-code').textContent!;
  await user.type(within(dialog).getByRole('textbox', { name: 'Code de confirmation' }), code);
}

describe('Décision n° 68 : menu Actions de la fiche d’une agence', () => {
  it('sans geo.referential Validation : bouton Actions verrouillé', () => {
    renderPage(<BranchActionsMenu branch={branch} />, {
      me: makeMe({ permissions: { 'geo.referential': 'READ' } }),
    });
    expect(
      screen.queryByRole('button', { name: 'Actions de l’agence Agence Nabeul' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Actions/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('Modifier ouvre la fenêtre de l’agence', async () => {
    withCircuits([]);
    const user = userEvent.setup();
    renderPage(<BranchActionsMenu branch={branch} />, { me: admin() });
    await user.click(screen.getByRole('button', { name: 'Actions de l’agence Agence Nabeul' }));
    await user.click(screen.getByRole('menuitem', { name: /Modifier l’agence/ }));
    expect(screen.getByRole('dialog', { name: 'Modifier Agence Nabeul' })).toBeVisible();
  });

  it('agence avec des circuits actifs : suppression désactivée, avec la raison', async () => {
    withCircuits([circuit(), circuit({ code: 'NAB-02' })]);
    const user = userEvent.setup();
    renderPage(<BranchActionsMenu branch={branch} />, { me: admin() });
    await user.click(screen.getByRole('button', { name: 'Actions de l’agence Agence Nabeul' }));
    const item = await screen.findByRole('menuitem', { name: /Supprimer l’agence/ });
    await waitFor(() => expect(item).toHaveAttribute('data-disabled'));
    expect(within(item).getByText('Supprimez d’abord ses 2 circuits')).toBeInTheDocument();
  });

  it('code à recopier, puis DELETE avec la version et retour à la liste', async () => {
    withCircuits([]);
    let query = '';
    server.use(
      http.delete(api(`/branches/${branch.id}`), ({ request }) => {
        query = new URL(request.url).search;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    const { router } = renderPage(<BranchActionsMenu branch={branch} />, {
      me: admin(),
      path: '/geo/branches/:id',
      at: `/geo/branches/${branch.id}`,
    });
    const dialog = await openDelete(user);
    expect(within(dialog).getByText(/Son code NABEUL pourra servir/)).toBeInTheDocument();
    const confirm = within(dialog).getByRole('button', { name: 'Supprimer l’agence' });
    expect(confirm).toBeDisabled();
    await typeCode(user, dialog);
    expect(confirm).toBeEnabled();
    await user.click(confirm);
    await waitFor(() => expect(query).toBe('?version=3'));
    await waitFor(() => expect(router.state.location.pathname).toBe('/geo/branches'));
    expect(toast.success).toHaveBeenCalledWith('Agence Agence Nabeul supprimée');
  });

  it('BRANCH_IN_USE : la fenêtre dit quoi faire avant de supprimer', async () => {
    withCircuits([]);
    server.use(
      http.delete(api(`/branches/${branch.id}`), () =>
        problem(422, 'BRANCH_IN_USE', {
          errors: [{ path: 'accounts', code: 'BRANCH_HAS_ACCOUNTS', message: 'x' }],
        }),
      ),
    );
    const user = userEvent.setup();
    renderPage(<BranchActionsMenu branch={branch} />, { me: admin() });
    const dialog = await openDelete(user);
    await typeCode(user, dialog);
    await user.click(within(dialog).getByRole('button', { name: 'Supprimer l’agence' }));
    expect(await within(dialog).findByText('Agence encore utilisée')).toBeInTheDocument();
    expect(
      within(dialog).getByText('Retirez d’abord l’agence du périmètre de ses comptes'),
    ).toBeInTheDocument();
  });
});
