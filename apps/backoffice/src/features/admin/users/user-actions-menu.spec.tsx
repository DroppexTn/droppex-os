import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { toast } from 'sonner';
import { describe, expect, it, vi } from 'vitest';
import { makeMe, makeUser } from '@/test/fixtures';
import { renderPage } from '@/test/render';
import { api, problem, server } from '@/test/server';
import { UserActionsMenu } from './user-actions-menu';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

const writer = () => makeMe({ permissions: { access: 'WRITE' } });

async function openMenu(user: ReturnType<typeof userEvent.setup>, name = 'Karim Trabelsi') {
  await user.click(screen.getByRole('button', { name: `Actions sur le compte ${name}` }));
}

describe('Décision n° 61 : menu Actions de la fiche d’un compte', () => {
  it('compte sans e-mail : l’envoi par e-mail est désactivé et le dit', async () => {
    const user = userEvent.setup();
    renderPage(<UserActionsMenu user={makeUser({ email: null, phone: '+21698450123' })} />, {
      me: writer(),
    });
    await openMenu(user);
    const item = screen.getByRole('menuitem', { name: /Envoyer les accès par e-mail/ });
    expect(item).toHaveAttribute('data-disabled');
    expect(within(item).getByText('Aucun e-mail sur ce compte')).toBeInTheDocument();
  });

  it('envoyer par e-mail : avertit du nouveau mot de passe, envoie EMAIL avec la version', async () => {
    const target = makeUser();
    let sent: unknown;
    server.use(
      http.post(api(`/admin/users/${target.id}/credentials`), async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ user: { ...target, version: 2 }, password: null });
      }),
    );
    const user = userEvent.setup();
    renderPage(<UserActionsMenu user={target} />, { me: writer() });
    await openMenu(user);
    await user.click(screen.getByRole('menuitem', { name: /Envoyer les accès par e-mail/ }));
    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).getByText(/karim@droppex\.com/)).toBeInTheDocument();
    expect(within(dialog).getByText(/Un nouveau mot de passe provisoire/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Envoyer les accès' }));
    await waitFor(() => expect(sent).toEqual({ version: 1, delivery: 'EMAIL' }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Accès envoyés à karim@droppex.com'),
    );
  });

  it('e-mail en panne : propose de copier les accès à la place', async () => {
    const target = makeUser();
    server.use(
      http.post(api(`/admin/users/${target.id}/credentials`), () =>
        problem(503, 'CREDENTIALS_EMAIL_FAILED'),
      ),
    );
    const user = userEvent.setup();
    renderPage(<UserActionsMenu user={target} />, { me: writer() });
    await openMenu(user);
    await user.click(screen.getByRole('menuitem', { name: /Envoyer les accès par e-mail/ }));
    await user.click(screen.getByRole('button', { name: 'Envoyer les accès' }));
    await user.click(await screen.findByRole('button', { name: 'Copier les accès à la place' }));
    expect(screen.getByRole('alertdialog', { name: 'Générer des accès à copier ?' })).toBeVisible();
  });

  it('copier les accès : message prêt à envoyer avec le mot de passe, copié en un clic', async () => {
    const target = makeUser();
    server.use(
      http.post(api(`/admin/users/${target.id}/credentials`), () =>
        HttpResponse.json({ user: { ...target, version: 2 }, password: 'Xy7#abcdEFGH2345' }),
      ),
    );
    const user = userEvent.setup();
    renderPage(<UserActionsMenu user={target} />, { me: writer() });
    await openMenu(user);
    await user.click(screen.getByRole('menuitem', { name: /Copier les accès/ }));
    await user.click(screen.getByRole('button', { name: 'Générer les accès' }));
    const dialog = await screen.findByRole('dialog', { name: 'Accès de Karim Trabelsi' });
    const message = within(dialog).getByRole('textbox', { name: 'Message à envoyer' });
    const text = (message as HTMLTextAreaElement).value;
    expect(text).toContain('Mot de passe provisoire : Xy7#abcdEFGH2345');
    expect(text).toContain('Identifiant : karim@droppex.com');
    expect(within(dialog).getByRole('link', { name: 'Ouvrir WhatsApp' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^https:\/\/wa\.me\/\?text=/),
    );
    await user.click(within(dialog).getByRole('button', { name: 'Copier le message' }));
    expect(await navigator.clipboard.readText()).toContain('Xy7#abcdEFGH2345');
    expect(toast.success).toHaveBeenCalledWith('Message copié');
  });

  it('supprimer : bloqué tant que le code affiché n’est pas recopié, puis retour à la liste', async () => {
    const target = makeUser();
    let deleted = '';
    server.use(
      http.delete(api(`/admin/users/${target.id}`), ({ request }) => {
        deleted = new URL(request.url).search;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    renderPage(<UserActionsMenu user={target} />, { me: writer(), path: '/admin/users/x' });
    await openMenu(user);
    await user.click(screen.getByRole('menuitem', { name: 'Supprimer le compte' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Supprimer ce compte ?' });
    const confirm = within(dialog).getByRole('button', { name: 'Supprimer le compte' });
    expect(confirm).toBeDisabled();
    const code = within(dialog).getByTestId('delete-code').textContent!;
    expect(code).toMatch(/^\d{6}$/);
    const input = within(dialog).getByRole('textbox', { name: 'Code de confirmation' });
    const wrong = code === '000000' ? '111111' : '000000';
    await user.type(input, wrong);
    expect(within(dialog).getByText('Le code ne correspond pas.')).toBeInTheDocument();
    expect(confirm).toBeDisabled();
    await user.clear(input);
    await user.type(input, code);
    expect(confirm).toBeEnabled();
    await user.click(confirm);
    await waitFor(() => expect(deleted).toBe('?version=1'));
    expect(await screen.findByText('autre page')).toBeInTheDocument();
  });

  it('désactiver : passe par le menu et rappelle la fermeture des sessions', async () => {
    const target = makeUser();
    server.use(
      http.post(api(`/admin/users/${target.id}/disable`), () =>
        HttpResponse.json({ ...target, status: 'DISABLED', version: 2 }),
      ),
    );
    const user = userEvent.setup();
    renderPage(<UserActionsMenu user={target} />, { me: writer() });
    await openMenu(user);
    await user.click(screen.getByRole('menuitem', { name: 'Désactiver le compte' }));
    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).getByText(/toutes ses sessions ouvertes seront fermées/)).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: 'Désactiver' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Compte désactivé'));
  });

  it('sans le niveau Édition : bouton verrouillé', () => {
    renderPage(<UserActionsMenu user={makeUser()} />, {
      me: makeMe({ permissions: { access: 'READ' } }),
    });
    expect(screen.getByRole('button', { name: /Actions/ })).toBeDisabled();
  });
});
