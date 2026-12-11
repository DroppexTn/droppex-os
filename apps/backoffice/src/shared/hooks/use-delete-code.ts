import { useState } from 'react';

export const DELETE_CODE_LENGTH = 6;

/** Code à 6 chiffres tiré au hasard (`crypto.getRandomValues`). */
function randomCode(): string {
  const values = crypto.getRandomValues(new Uint32Array(DELETE_CODE_LENGTH));
  return Array.from(values, (value) => String(value % 10)).join('');
}

/**
 * Code de confirmation d'une suppression (décisions n° 61 et 68) : affiché, à recopier avant
 * d'activer le bouton. `reset()` en tire un nouveau à chaque ouverture de la fenêtre. Vérifié par
 * l'interface seulement : le serveur reste seul juge de la suppression.
 */
export function useDeleteCode() {
  const [code, setCode] = useState('');
  const [typed, setTyped] = useState('');
  return {
    code,
    typed,
    setTyped,
    matches: code !== '' && typed === code,
    reset: () => {
      setCode(randomCode());
      setTyped('');
    },
  };
}
