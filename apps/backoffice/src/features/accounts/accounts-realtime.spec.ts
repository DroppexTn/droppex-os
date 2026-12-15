import { getAccountsGetQueryKey, getAccountsListQueryKey } from '@droppex/api-client';
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { ACCOUNT_CHANGED_MESSAGE, listenAccountChanges } from './accounts-realtime';

/** Fausse connexion : garde les écouteurs pour simuler un message du serveur. */
function fakeSocket() {
  const listeners = new Map<string, Set<(message: unknown) => void>>();
  return {
    on(event: string, listener: (message: unknown) => void) {
      listeners.set(event, (listeners.get(event) ?? new Set()).add(listener));
    },
    off(event: string, listener: (message: unknown) => void) {
      listeners.get(event)?.delete(listener);
    },
    receive(event: string, message: unknown) {
      for (const listener of listeners.get(event) ?? []) listener(message);
    },
  };
}

const ID = '0193e5a0-0000-7000-8000-000000000001';

function setup(cachedVersion?: number) {
  const queryClient = new QueryClient();
  const listKey = getAccountsListQueryKey({ page: 1 });
  const detailKey = getAccountsGetQueryKey(ID);
  queryClient.setQueryData(listKey, { items: [], page: 1, pageSize: 25, total: 0 });
  if (cachedVersion !== undefined)
    queryClient.setQueryData(detailKey, { id: ID, version: cachedVersion });
  const socket = fakeSocket();
  const stop = listenAccountChanges(socket, queryClient);
  const stale = (key: readonly unknown[]) => queryClient.getQueryState(key)?.isInvalidated ?? false;
  return { socket, stop, stale, listKey, detailKey };
}

describe('DAT §9 : comptes clients tenus à jour par le temps réel', () => {
  it('un changement recharge les listes et la fiche plus ancienne', () => {
    const { socket, stale, listKey, detailKey } = setup(3);
    socket.receive(ACCOUNT_CHANGED_MESSAGE, { id: ID, version: 4 });
    expect(stale(listKey)).toBe(true);
    expect(stale(detailKey)).toBe(true);
  });

  it('une fiche déjà à jour (action faite sur cet écran) n’est pas relue', () => {
    const { socket, stale, listKey, detailKey } = setup(4);
    socket.receive(ACCOUNT_CHANGED_MESSAGE, { id: ID, version: 4 });
    expect(stale(listKey)).toBe(true);
    expect(stale(detailKey)).toBe(false);
  });

  it('un compte supprimé (version nulle) fait relire sa fiche', () => {
    const { socket, stale, detailKey } = setup(9);
    socket.receive(ACCOUNT_CHANGED_MESSAGE, { id: ID, version: null });
    expect(stale(detailKey)).toBe(true);
  });

  it('un message mal formé est ignoré, et l’écoute s’arrête sur demande', () => {
    const { socket, stop, stale, listKey } = setup();
    socket.receive(ACCOUNT_CHANGED_MESSAGE, { id: 42 });
    expect(stale(listKey)).toBe(false);
    stop();
    socket.receive(ACCOUNT_CHANGED_MESSAGE, { id: ID, version: 1 });
    expect(stale(listKey)).toBe(false);
  });
});
