import type { Me } from '@droppex/api-client';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { toast } from 'sonner';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LockButton } from '@/app/layouts/lock-button';
import { UserMenu } from '@/app/layouts/user-menu';
import { makeMe } from '@/test/fixtures';
import { renderPage } from '@/test/render';
import { api, problem, server } from '@/test/server';
import { useScreenLock } from '@/shared/screen-lock/screen-lock-store';
import { ScreenLockCard } from './screen-lock-card';

const OFF = makeMe();
const ON = makeMe({ screenLock: { enabled: true, idleMinutes: null, locked: false } });

afterEach(() => {
  useScreenLock.setState({ locked: false });
  localStorage.clear();
  vi.restoreAllMocks();
});

/** `GET /me` relu après chaque écriture : renvoie le profil courant. */
function serveMe(initial: Me) {
  const state = { me: initial };
  server.use(http.get(api('/me'), () => HttpResponse.json(state.me)));
  return state;
}

async function fillPinForm(
  user: ReturnType<typeof userEvent.setup>,
  {
    pin,
    confirm = pin,
    password = 'MotDePasse8',
  }: { pin: string; confirm?: string; password?: string },
) {
  const dialog = await screen.findByRole('dialog');
  await user.type(within(dialog).getByLabelText(/^Code PIN/), pin);
  await user.type(within(dialog).getByLabelText(/^Confirmer le code PIN/), confirm);
  await user.type(within(dialog).getByLabelText(/^Mot de passe actuel/), password);
  return dialog;
}

describe('Décision 101 : carte « Verrouillage de l’écran » de Mon compte', () => {
  it('Décision 101 : désactivé par défaut, sans réglage ni raccourci affichés', async () => {
    serveMe(OFF);
    renderPage(<ScreenLockCard />, { me: OFF });
    expect(
      await screen.findByRole('switch', { name: 'Verrouillage de l’écran' }),
    ).not.toBeChecked();
    expect(screen.getByText('Désactivé')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Changer le code PIN/ })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Verrouiller maintenant/ }),
    ).not.toBeInTheDocument();
  });

  it('Décision 101 : activer envoie le PIN et le mot de passe, puis affiche les réglages', async () => {
    const user = userEvent.setup();
    const me = serveMe(OFF);
    const bodies: unknown[] = [];
    server.use(
      http.put(api('/me/screen-lock'), async ({ request }) => {
        bodies.push(await request.json());
        me.me = ON;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderPage(<ScreenLockCard />, { me: OFF });
    await user.click(await screen.findByRole('switch', { name: 'Verrouillage de l’écran' }));
    const dialog = await fillPinForm(user, { pin: '4827' });
    await user.click(within(dialog).getByRole('button', { name: 'Activer le verrouillage' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(bodies).toEqual([{ pin: '4827', currentPassword: 'MotDePasse8' }]);
    expect(await screen.findByRole('switch', { name: 'Verrouillage de l’écran' })).toBeChecked();
    expect(screen.getByRole('button', { name: /Changer le code PIN/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Verrouiller maintenant/ })).toBeInTheDocument();
  });

  it('Décision 101 : deux PIN différents sont refusés avant tout envoi', async () => {
    const user = userEvent.setup();
    serveMe(OFF);
    let calls = 0;
    server.use(
      http.put(api('/me/screen-lock'), () => {
        calls += 1;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderPage(<ScreenLockCard />, { me: OFF });
    await user.click(await screen.findByRole('switch', { name: 'Verrouillage de l’écran' }));
    const dialog = await fillPinForm(user, { pin: '4827', confirm: '4828' });
    await user.click(within(dialog).getByRole('button', { name: 'Activer le verrouillage' }));

    expect(
      await within(dialog).findByText('Les deux codes PIN ne correspondent pas'),
    ).toBeInTheDocument();
    expect(calls).toBe(0);
  });

  it('Décision 101 : tout PIN de 4 chiffres est accepté, même 0000', async () => {
    const user = userEvent.setup();
    const me = serveMe(OFF);
    const bodies: unknown[] = [];
    server.use(
      http.put(api('/me/screen-lock'), async ({ request }) => {
        bodies.push(await request.json());
        me.me = ON;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderPage(<ScreenLockCard />, { me: OFF });
    await user.click(await screen.findByRole('switch', { name: 'Verrouillage de l’écran' }));
    const dialog = await fillPinForm(user, { pin: '0000' });
    await user.click(within(dialog).getByRole('button', { name: 'Activer le verrouillage' }));

    await waitFor(() => expect(bodies).toEqual([{ pin: '0000', currentPassword: 'MotDePasse8' }]));
  });

  it('Décision 101 : mot de passe faux, erreur sous le champ, mot de passe effacé', async () => {
    const user = userEvent.setup();
    serveMe(OFF);
    server.use(
      http.put(api('/me/screen-lock'), () =>
        problem(422, 'CURRENT_PASSWORD_INVALID', {
          errors: [{ path: 'currentPassword', code: 'CURRENT_PASSWORD_INVALID', message: 'x' }],
        }),
      ),
    );
    renderPage(<ScreenLockCard />, { me: OFF });
    await user.click(await screen.findByRole('switch', { name: 'Verrouillage de l’écran' }));
    const dialog = await fillPinForm(user, { pin: '4827', password: 'Faux12345' });
    await user.click(within(dialog).getByRole('button', { name: 'Activer le verrouillage' }));

    expect(await within(dialog).findByText('Mot de passe actuel incorrect')).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/^Mot de passe actuel/)).toHaveValue('');
  });

  it('Décision 101 : changer le délai d’inactivité envoie le nombre de minutes', async () => {
    const user = userEvent.setup();
    const success = vi.spyOn(toast, 'success');
    const me = serveMe(ON);
    const bodies: unknown[] = [];
    server.use(
      http.patch(api('/me/screen-lock'), async ({ request }) => {
        bodies.push(await request.json());
        me.me = makeMe({ screenLock: { enabled: true, idleMinutes: 15, locked: false } });
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderPage(<ScreenLockCard />, { me: ON });
    await user.click(
      await screen.findByRole('combobox', { name: 'Verrouiller automatiquement après' }),
    );
    await user.click(await screen.findByRole('option', { name: '15 minutes' }));

    await waitFor(() => expect(bodies).toEqual([{ idleMinutes: 15 }]));
    await waitFor(() => expect(success).toHaveBeenCalledWith('Délai de verrouillage enregistré'));
  });

  it('Décision 101 : désactiver demande le mot de passe', async () => {
    const user = userEvent.setup();
    const me = serveMe(ON);
    const bodies: unknown[] = [];
    server.use(
      http.post(api('/me/screen-lock/disable'), async ({ request }) => {
        bodies.push(await request.json());
        me.me = OFF;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderPage(<ScreenLockCard />, { me: ON });
    await user.click(await screen.findByRole('switch', { name: 'Verrouillage de l’écran' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Désactiver le verrouillage de l’écran ?',
    });
    await user.type(within(dialog).getByLabelText(/^Mot de passe actuel/), 'MotDePasse8');
    await user.click(within(dialog).getByRole('button', { name: 'Désactiver' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(bodies).toEqual([{ currentPassword: 'MotDePasse8' }]);
    expect(
      await screen.findByRole('switch', { name: 'Verrouillage de l’écran' }),
    ).not.toBeChecked();
  });
});

describe('Décision 101 : actions rapides seulement quand le verrouillage est activé', () => {
  it('Décision 101 : désactivé, ni bouton dans l’en-tête ni entrée dans le menu', async () => {
    const user = userEvent.setup();
    renderPage(
      <>
        <LockButton />
        <UserMenu />
      </>,
      { me: OFF },
    );
    expect(screen.queryByRole('button', { name: 'Verrouiller l’écran' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Menu de|menu/i }));
    expect(await screen.findByRole('menu')).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: /Verrouiller l’écran/ })).not.toBeInTheDocument();
  });

  it('Décision 101 : activé, le bouton et l’entrée du menu verrouillent l’écran', async () => {
    const user = userEvent.setup();
    server.use(
      http.post(api('/me/screen-lock/lock'), () => new HttpResponse(null, { status: 204 })),
    );
    renderPage(
      <>
        <LockButton />
        <UserMenu />
      </>,
      { me: ON },
    );
    expect(screen.getByRole('button', { name: 'Verrouiller l’écran' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Menu de|menu/i }));
    await user.click(await screen.findByRole('menuitem', { name: /Verrouiller l’écran/ }));
    expect(useScreenLock.getState().locked).toBe(true);
  });
});
