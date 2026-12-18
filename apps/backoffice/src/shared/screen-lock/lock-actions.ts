import type { TFunction } from 'i18next';
import { toast } from 'sonner';
import { modShiftShortcut } from '../keyboard';
import { lockScreen } from './screen-lock-store';

/** Raccourci du verrouillage : Ctrl+Maj+L (⌘+⇧+L sur Mac), décision n° 101. */
export const LOCK_SHORTCUT = modShiftShortcut('l');

/** Adresse de la carte de réglage dans Mon compte. */
export const SCREEN_LOCK_SETTINGS_PATH = '/account#screen-lock';

/**
 * Action rapide (bouton, menu, palette, raccourci) : verrouille, ou, si le verrouillage n'est pas
 * activé, le dit avec un lien vers Mon compte.
 */
export function requestLock(t: TFunction, openSettings: () => void): void {
  if (lockScreen()) return;
  toast.info(t('lock:notEnabled'), {
    description: t('lock:notEnabledHelp'),
    action: { label: t('lock:configure'), onClick: openSettings },
  });
}
