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
