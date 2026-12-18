/** Poste Apple : les raccourcis s'affichent avec ⌘ au lieu de Ctrl (les deux sont acceptés). */
export const IS_APPLE =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent);

/** Libellé et valeur `aria-keyshortcuts` d'un raccourci Ctrl/⌘ + lettre. */
export function modShortcut(key: string) {
  const upper = key.toUpperCase();
  return {
    label: IS_APPLE ? `⌘ ${upper}` : `Ctrl ${upper}`,
    aria: IS_APPLE ? `Meta+${upper}` : `Control+${upper}`,
  };
}

/**
 * Raccourci Ctrl+Maj / ⌘+⇧ + lettre : touches à afficher une par une (`Kbd`), libellé d'une ligne et
 * valeur `aria-keyshortcuts`. Il marche aussi dans un champ de saisie : la combinaison n'écrit rien.
 */
export function modShiftShortcut(key: string) {
  const upper = key.toUpperCase();
  const keys = IS_APPLE ? ['⌘', '⇧', upper] : ['Ctrl', 'Shift', upper];
  return {
    keys,
    label: keys.join(' '),
    aria: IS_APPLE ? `Meta+Shift+${upper}` : `Control+Shift+${upper}`,
  };
}

/** Vrai si l'événement correspond à Ctrl+Maj / ⌘+⇧ + `key` (sans Alt). */
export function isModShift(event: KeyboardEvent, key: string): boolean {
  return (
    (event.ctrlKey || event.metaKey) &&
    event.shiftKey &&
    !event.altKey &&
    event.key.toLowerCase() === key.toLowerCase()
  );
}

/** Vrai si l'événement vient d'un champ de saisie : un raccourci d'une lettre ne s'y déclenche pas. */
export function isTypingTarget(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement ||
      target.isContentEditable)
  );
}
