import { useEffect } from 'react';
import { endSession } from '../auth/session';
import { useMe } from '../auth/use-me';
import { LockScreen } from './lock-screen';
import { listenScreenLockAcrossTabs, useScreenLock } from './screen-lock-store';
import { useIdleLock, useLockShortcut } from './use-screen-lock-triggers';

/**
 * Verrouillage de l'écran dans la coquille (décision n° 101) : raccourci, verrouillage automatique
 * après inactivité, synchronisation avec les autres onglets du poste et écran de verrouillage
 * par-dessus la page, qui reste montée dessous.
 */
export function ScreenLockHost() {
  const me = useMe();
  const locked = useScreenLock((state) => state.locked);
  useLockShortcut();
  useIdleLock(me.screenLock.enabled ? me.screenLock.idleMinutes : null);
  useEffect(() => listenScreenLockAcrossTabs((reason) => void endSession(reason)), []);
  return locked ? <LockScreen /> : null;
}
