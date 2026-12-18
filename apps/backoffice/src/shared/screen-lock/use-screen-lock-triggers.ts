import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { isModShift } from '../keyboard';
import { requestLock, SCREEN_LOCK_SETTINGS_PATH } from './lock-actions';
import { lockScreen, useScreenLock } from './screen-lock-store';

/** Dernière activité, partagée par les onglets du poste (ms). */
export const ACTIVITY_STORAGE_KEY = 'droppex.backoffice.activity';
/** Une écriture d'activité au plus toutes les 5 s ; contrôle du délai toutes les 15 s. */
const ACTIVITY_WRITE_MS = 5_000;
const IDLE_CHECK_MS = 15_000;
const ACTIVITY_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'];

/** Ctrl+Maj+L / ⌘+⇧+L, partout, champs de saisie compris (décision n° 101). */
export function useLockShortcut(): void {
  const { t } = useTranslation();
  const navigate = useNavigate();
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isModShift(event, 'l') || event.repeat) return;
      event.preventDefault();
      if (useScreenLock.getState().locked) return;
      requestLock(t, () => void navigate(SCREEN_LOCK_SETTINGS_PATH));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [t, navigate]);
}

function readActivity(): number {
  try {
    return Number(localStorage.getItem(ACTIVITY_STORAGE_KEY)) || 0;
  } catch {
    return 0;
  }
}

/**
 * Verrouillage automatique après `idleMinutes` sans activité dans aucun onglet du back-office
 * (décision n° 101 ; `null` = jamais). La dernière activité est partagée par le stockage du poste :
 * travailler dans un onglet empêche les autres de se verrouiller.
 */
export function useIdleLock(idleMinutes: number | null): void {
  const locked = useScreenLock((state) => state.locked);
  useEffect(() => {
    if (!idleMinutes || locked) return;
    let lastActivity = Date.now();
    let lastWrite = 0;
    const record = () => {
      lastActivity = Date.now();
      if (lastActivity - lastWrite < ACTIVITY_WRITE_MS) return;
      lastWrite = lastActivity;
      try {
        localStorage.setItem(ACTIVITY_STORAGE_KEY, String(lastActivity));
      } catch {
        // stockage bloqué : l'activité de cet onglet seul compte
      }
    };
    record();
    const options = { passive: true, capture: true } as const;
    for (const name of ACTIVITY_EVENTS) window.addEventListener(name, record, options);
    const timer = setInterval(() => {
      const last = Math.max(lastActivity, readActivity());
      if (Date.now() - last >= idleMinutes * 60_000) lockScreen();
    }, IDLE_CHECK_MS);
    return () => {
      clearInterval(timer);
      for (const name of ACTIVITY_EVENTS) window.removeEventListener(name, record, options);
    };
  }, [idleMinutes, locked]);
}
