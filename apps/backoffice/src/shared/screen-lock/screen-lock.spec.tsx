import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { toast } from 'sonner';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sessionState } from '@/shared/auth/session-store';
import { makeMe } from '@/test/fixtures';
import { renderRoutes } from '@/test/render';
import { api, problem, server } from '@/test/server';
import { ScreenLockHost } from './screen-lock-host';
import {
  LOCK_ENDED_STORAGE_KEY,
  LOCK_STORAGE_KEY,
  lockScreen,
  restoreLock,
  useScreenLock,
} from './screen-lock-store';

const ME = makeMe({ screenLock: { enabled: true, idleMinutes: null, locked: false } });

afterEach(() => {
  useScreenLock.setState({ locked: false });
  localStorage.removeItem(LOCK_STORAGE_KEY);
  localStorage.removeItem(LOCK_ENDED_STORAGE_KEY);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Page en cours (formulaire à moitié rempli) avec la couche de verrouillage de la coquille. */
function renderShell(me = ME) {
  return renderRoutes(
    [
      {
        path: '/',
        element: (
          <>
            <label>
              Nom du client
              <input />
            </label>
            <ScreenLockHost />
          </>
        ),
      },
      { path: '/account', element: <p>Mon compte</p> },
      { path: '/login', element: <p>Connexion</p> },
    ],
    { me },
  );
}

function serveLock(unlock: () => Response = () => new HttpResponse(null, { status: 204 })) {
  const calls = { lock: 0, unlock: [] as unknown[] };
  server.use(
    http.post(api('/me/screen-lock/lock'), () => {
      calls.lock += 1;
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(api('/me/screen-lock/unlock'), async ({ request }) => {
      calls.unlock.push(await request.json());
      return unlock();
    }),
  );
  return calls;
}

describe('Décision 101 : écran de verrouillage', () => {
  it('Décision 101 : verrouiller cache la page sans la démonter ; le bon PIN la rend telle quelle', async () => {
    const user = userEvent.setup();
    const calls = serveLock();
    const { container } = renderShell();
    const field = screen.getByLabelText('Nom du client');
    await user.type(field, 'Boutique Yasmine');

    act(() => {
      lockScreen();
    });
    const dialog = await screen.findByRole('dialog', { name: 'Écran verrouillé' });
    expect(dialog).toBeInTheDocument();
    // La page reste montée (saisie gardée) mais cachée, inerte et ignorée des lecteurs d'écran
    expect(container).toHaveAttribute('aria-hidden', 'true');
    expect(container.inert).toBe(true);
    expect(container.style.visibility).toBe('hidden');
    expect(document.title).toBe('Écran verrouillé · Droppex');
    expect(localStorage.getItem(LOCK_STORAGE_KEY)).toBe(ME.id);
    await waitFor(() => expect(calls.lock).toBe(1));

    await user.type(screen.getByLabelText('Code PIN à 4 chiffres'), '4827');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calls.unlock).toEqual([{ pin: '4827' }]);
    expect(container).not.toHaveAttribute('aria-hidden');
    expect(container.inert).toBe(false);
    expect(screen.getByLabelText('Nom du client')).toHaveValue('Boutique Yasmine');
    expect(localStorage.getItem(LOCK_STORAGE_KEY)).toBeNull();
  });

  it('Décision 101 : PIN faux, essais restants annoncés, dernier essai signalé', async () => {
    const user = userEvent.setup();
    let remaining = 3;
    serveLock(() => problem(422, 'SCREEN_LOCK_PIN_INVALID', { remainingAttempts: remaining }));
    renderShell();
    act(() => {
      lockScreen();
    });
    const pin = await screen.findByLabelText('Code PIN à 4 chiffres');
    await user.type(pin, '1111');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Code PIN incorrect. Encore 3 essais.',
    );
    // Champ vidé, prêt pour un nouvel essai
    await waitFor(() => expect(pin).toHaveValue(''));
    remaining = 1;
    await user.type(pin, '2222');
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Code PIN incorrect. Dernier essai avant la déconnexion.',
      ),
    );
    expect(screen.getByRole('dialog', { name: 'Écran verrouillé' })).toBeInTheDocument();
  });

  it('Décision 101 : trop de PIN faux, la session se ferme et les autres onglets suivent', async () => {
    const user = userEvent.setup();
    serveLock(() => problem(403, 'SCREEN_LOCK_ATTEMPTS_EXCEEDED'));
    renderShell();
    act(() => {
      lockScreen();
    });
    await user.type(await screen.findByLabelText('Code PIN à 4 chiffres'), '1111');
    await waitFor(() => expect(sessionState().status).toBe('anonymous'));
    expect(sessionState().notice).toBe('SCREEN_LOCK_SIGNED_OUT');
    expect(localStorage.getItem(LOCK_ENDED_STORAGE_KEY)).toMatch(/^SCREEN_LOCK_SIGNED_OUT:/);
    expect(useScreenLock.getState().locked).toBe(false);
  });

  it('Décision 101 : réseau coupé, l’essai n’est pas perdu de vue', async () => {
    const user = userEvent.setup();
    serveLock(() => HttpResponse.error());
    renderShell();
    act(() => {
      lockScreen();
    });
    await user.type(await screen.findByLabelText('Code PIN à 4 chiffres'), '4827');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Vérification impossible : vérifiez la connexion, puis réessayez.',
    );
  });

  it('Décision 101 : Ctrl+Maj+L verrouille, même depuis un champ de saisie', async () => {
    const user = userEvent.setup();
    serveLock();
    renderShell();
    await user.click(screen.getByLabelText('Nom du client'));
    await user.keyboard('{Control>}{Shift>}L{/Shift}{/Control}');
    expect(await screen.findByRole('dialog', { name: 'Écran verrouillé' })).toBeInTheDocument();
    expect(screen.getByLabelText('Nom du client', { selector: 'input' })).not.toHaveValue('L');
  });

  it('Décision 101 : raccourci sans verrouillage activé, renvoi vers Mon compte', async () => {
    const user = userEvent.setup();
    const info = vi.spyOn(toast, 'info');
    renderShell(makeMe());
    await user.keyboard('{Control>}{Shift>}L{/Shift}{/Control}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(info).toHaveBeenCalledWith(
      'Le verrouillage de l’écran n’est pas activé',
      expect.objectContaining({ action: expect.objectContaining({ label: 'Configurer' }) }),
    );
  });

  it('Décision 101 : les onglets du poste se verrouillent et se déverrouillent ensemble', async () => {
    renderShell();
    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', { key: LOCK_STORAGE_KEY, newValue: ME.id }),
      );
    });
    expect(await screen.findByRole('dialog', { name: 'Écran verrouillé' })).toBeInTheDocument();
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: LOCK_STORAGE_KEY, newValue: null }));
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('Décision 101 : verrouillage automatique après le délai d’inactivité choisi', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    serveLock();
    renderShell(makeMe({ screenLock: { enabled: true, idleMinutes: 5, locked: false } }));
    act(() => {
      vi.advanceTimersByTime(4 * 60_000);
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(60_000 + 15_000);
    });
    expect(screen.getByRole('dialog', { name: 'Écran verrouillé' })).toBeInTheDocument();
  });

  it('Décision 101 : un écran verrouillé le reste au rechargement (serveur ou drapeau du poste)', () => {
    serveLock();
    restoreLock(makeMe({ screenLock: { enabled: true, idleMinutes: null, locked: true } }));
    expect(useScreenLock.getState().locked).toBe(true);

    useScreenLock.setState({ locked: false });
    localStorage.setItem(LOCK_STORAGE_KEY, ME.id);
    restoreLock(ME);
    expect(useScreenLock.getState().locked).toBe(true);

    // Drapeau d'une autre personne : effacé, rien n'est verrouillé
    useScreenLock.setState({ locked: false });
    localStorage.setItem(LOCK_STORAGE_KEY, 'autre-personne');
    restoreLock(ME);
    expect(useScreenLock.getState().locked).toBe(false);
    expect(localStorage.getItem(LOCK_STORAGE_KEY)).toBeNull();
  });
});
