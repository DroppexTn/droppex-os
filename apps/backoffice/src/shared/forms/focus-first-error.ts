import { useCallback, useRef } from 'react';

const FOCUSABLE =
  'input:not([type="hidden"]):not([disabled]), button:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
/** Champ (`aria-invalid`) ou groupe sans rôle de champ (`data-invalid` : liste des rôles, périmètre) */
const INVALID = '[aria-invalid="true"], [data-invalid="true"]';
/** Environ 200 ms d'attente du rendu des erreurs */
const MAX_FRAMES = 12;

/**
 * Amène à l'écran le premier champ en erreur, **dans l'ordre de la page** (guide UI/UX §6.8) :
 * défilement doux jusqu'au champ (centré, dans la page ou le corps défilant d'une fenêtre), puis
 * focus. Un groupe (`fieldset` des rôles, du périmètre) donne le focus à son premier contrôle.
 * Sans champ en erreur, l'alerte d'erreur générale du formulaire. Attend le rendu : les
 * `aria-invalid` posés par `setError` n'arrivent dans la page qu'après la fin de l'envoi, d'où
 * quelques images d'attente avant de se rabattre sur l'alerte.
 */
export function focusFirstError(root: HTMLElement | null, framesLeft = MAX_FRAMES): void {
  if (!root) return;
  requestAnimationFrame(() => {
    const invalid = root.querySelector<HTMLElement>(INVALID);
    if (!invalid && framesLeft > 0) {
      focusFirstError(root, framesLeft - 1);
      return;
    }
    const target = invalid ?? root.querySelector<HTMLElement>('[role="alert"]');
    if (!target) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    target.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
    const focusable = target.matches(FOCUSABLE)
      ? target
      : target.querySelector<HTMLElement>(FOCUSABLE);
    focusable?.focus({ preventScroll: true });
  });
}

/**
 * Formulaire qui mène au premier champ en erreur : `formRef` sur la balise `<form>`, puis
 * `focusFirstError()` en second argument de `handleSubmit` (erreurs du navigateur) et après
 * chaque erreur placée par le serveur. Avec `useForm({ shouldFocusError: false })` : le focus de
 * React Hook Form suit l'ordre d'inscription des champs, pas celui de la page, et ignore les groupes.
 */
export function useFormErrorFocus<T extends HTMLElement = HTMLFormElement>() {
  const formRef = useRef<T>(null);
  const focus = useCallback(() => focusFirstError(formRef.current), []);
  return { formRef, focusFirstError: focus };
}
