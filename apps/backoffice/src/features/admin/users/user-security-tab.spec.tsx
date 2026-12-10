import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { makeMe, makeUser } from '@/test/fixtures';
import { renderPage } from '@/test/render';
import { api, server } from '@/test/server';
import { UserSecurityTab } from './user-security-tab';

function servePolicy() {
  server.use(
    http.get(api('/admin/password-policy'), () =>
      HttpResponse.json({ minLength: 12, weakMinLength: 6 }),
    ),
    http.get(api('/admin/roles'), () => HttpResponse.json([])),
  );
}

describe('Décision n° 60 : mots de passe faibles autorisés sur le compte', () => {
  it('niveau Validation : l’interrupteur enregistre le réglage', async () => {
    servePolicy();
    const target = makeUser();
    let sent: Record<string, unknown> | undefined;
    server.use(
      http.put(api(`/admin/users/${target.id}/weak-password`), async ({ request }) => {
        sent = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({ ...target, weakPasswordAllowed: true, version: 2 });
      }),
    );
    const user = userEvent.setup();
    renderPage(<UserSecurityTab user={target} self={false} />, {
      me: makeMe({ permissions: { access: 'APPROVE' } }),
    });

    const toggle = await screen.findByRole('switch', { name: 'Mots de passe faibles autorisés' });
    expect(screen.getByText('Règle standard')).toBeInTheDocument();
    expect(screen.queryByText('Sécurité réduite')).not.toBeInTheDocument();
    await user.click(toggle);
    // Alerte de sécurité tant que l'option est activée
    expect(screen.getByText('Sécurité réduite')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Le mot de passe actuel ne change pas : le réglage vaut pour les prochains.',
      ),
    ).toBeInTheDocument();
    const saves = screen.getAllByRole('button', { name: 'Enregistrer' });
    await user.click(saves[saves.length - 1]!);
    await waitFor(() => expect(sent).toEqual({ version: 1, weakPasswordAllowed: true }));
  });

  it('niveau Édition : réglage visible mais verrouillé', async () => {
    servePolicy();
    renderPage(<UserSecurityTab user={makeUser()} self={false} />, {
      me: makeMe({ permissions: { access: 'WRITE' } }),
    });
    expect(
      await screen.findByRole('switch', { name: 'Mots de passe faibles autorisés' }),
    ).toBeDisabled();
    expect(screen.getByText('Modifiable au niveau Validation')).toBeInTheDocument();
  });

  it('réinitialisation : suit le réglage, avertissement en direct sans blocage', async () => {
    servePolicy();
    const target = makeUser({ weakPasswordAllowed: true });
    let sent: Record<string, unknown> | undefined;
    server.use(
      http.post(api(`/admin/users/${target.id}/password`), async ({ request }) => {
        sent = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({
          ...target,
          version: 2,
          passwordWarnings: ['TOO_SHORT', 'TOO_COMMON'],
        });
      }),
    );
    const user = userEvent.setup();
    renderPage(<UserSecurityTab user={target} self={false} />, {
      me: makeMe({ permissions: { access: 'WRITE' } }),
    });

    expect(await screen.findByText('6 caractères minimum.')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Nouveau mot de passe/), '123456');
    expect(screen.getByRole('status')).toHaveTextContent('Mot de passe faible :');
    await user.click(screen.getByRole('button', { name: 'Réinitialiser' }));
    await waitFor(() => expect(sent).toEqual({ version: target.version, password: '123456' }));
  });
});
