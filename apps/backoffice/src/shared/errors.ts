import { isApiProblem, type ProblemFieldError } from '@droppex/api-client/http';
import type { TFunction } from 'i18next';
import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';

/** Code stable de l'erreur (`NETWORK_ERROR`, `VERSION_CONFLICT`…), `UNKNOWN` sinon */
export function problemCode(error: unknown): string {
  return isApiProblem(error) ? error.code : 'UNKNOWN';
}

/**
 * Message traduit d'une erreur d'API, tiré du code stable (`errors:codes.<code>`, guide UI/UX
 * principe 7). À défaut de traduction, le titre déjà traduit par le serveur.
 */
export function problemMessage(t: TFunction, error: unknown): string {
  if (!isApiProblem(error)) return t('errors:codes.UNKNOWN');
  return t(`errors:codes.${error.code}`, {
    defaultValue: error.title || t('errors:codes.UNKNOWN'),
  });
}

/** Message d'une erreur de champ (`errors[]`) : violation de mot de passe, code Zod, sinon le texte du serveur */
export function fieldErrorMessage(t: TFunction, error: ProblemFieldError): string {
  if (error.code) {
    const password = t(`errors:password.${error.code}`, { defaultValue: '' });
    if (password) return password;
    const code = t(`errors:codes.${error.code}`, { defaultValue: '' });
    if (code) return code;
    // SCOPE_NOT_ALLOWED_BY_ROLES : le détail porte le type de périmètre attendu (décision n° 59)
    const scopeKind = t(`errors:scopeKind.${error.code}`, { defaultValue: '' });
    if (scopeKind) return scopeKind;
  }
  return error.message;
}

/**
 * Place les erreurs de champ du serveur sous les champs du formulaire (jamais seulement dans une
 * notification, guide §6.8). `fields` liste les champs du formulaire ; renvoie vrai si au moins
 * une erreur a été placée.
 */
export function applyServerFieldErrors<T extends FieldValues>(
  t: TFunction,
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly string[],
  /** Correspondance chemin du serveur → champ du formulaire */
  pathMap: Record<string, string> = {},
): boolean {
  if (!isApiProblem(error)) return false;
  // Plusieurs détails sur un même champ (mot de passe trop court ET trop courant) : tous affichés
  const messages = new Map<string, string[]>();
  for (const fieldError of error.errors) {
    const field = pathMap[fieldError.path] ?? fieldError.path;
    if (!fields.includes(field)) continue;
    const message = fieldErrorMessage(t, fieldError);
    const list = messages.get(field) ?? [];
    if (!list.includes(message)) list.push(message);
    messages.set(field, list);
  }
  for (const [field, list] of messages) {
    setError(field as Path<T>, { type: 'server', message: list.join(' · ') });
  }
  return messages.size > 0;
}
