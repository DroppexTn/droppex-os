import { ApiProblem } from '@droppex/api-client/http';
import { describe, expect, it, vi } from 'vitest';
import { applyServerFieldErrors } from './errors';
import { i18n } from './i18n';

const t = i18n.t.bind(i18n);

describe('Guide UI/UX §6.8 : erreurs du serveur sous les champs', () => {
  it('plusieurs refus du même champ sont tous affichés, une seule fois chacun', () => {
    const setError = vi.fn();
    const problem = new ApiProblem(422, 'PASSWORD_POLICY_VIOLATED', '', [
      { path: 'password', code: 'TOO_SHORT', message: '' },
      { path: 'password', code: 'TOO_COMMON', message: '' },
      { path: 'password', code: 'TOO_COMMON', message: '' },
    ]);
    expect(applyServerFieldErrors(t, problem, setError, ['password'])).toBe(true);
    expect(setError).toHaveBeenCalledTimes(1);
    expect(setError).toHaveBeenCalledWith('password', {
      type: 'server',
      message: 'Mot de passe trop court · Mot de passe trop courant',
    });
  });

  it('décision n° 59 : le type de périmètre attendu est traduit, jamais affiché brut', () => {
    const setError = vi.fn();
    const problem = new ApiProblem(422, 'SCOPE_NOT_ALLOWED_BY_ROLES', '', [
      { path: 'scopes', code: 'SINGLE_BRANCH', message: 'SINGLE_BRANCH' },
    ]);
    applyServerFieldErrors(t, problem, setError, ['scope'], { scopes: 'scope' });
    expect(setError).toHaveBeenCalledWith('scope', {
      type: 'server',
      message: 'Les rôles choisis imposent une seule agence',
    });
  });

  it('décision n° 50 : e-mail ou téléphone pris, chacun sous son champ', () => {
    const setError = vi.fn();
    const problem = new ApiProblem(409, 'USER_IDENTIFIER_TAKEN', '', [
      { path: 'phone', code: 'USER_PHONE_TAKEN', message: '' },
    ]);
    applyServerFieldErrors(t, problem, setError, ['email', 'phone']);
    expect(setError).toHaveBeenCalledWith('phone', {
      type: 'server',
      message: 'Téléphone déjà utilisé par un autre compte',
    });
    expect(setError).not.toHaveBeenCalledWith('email', expect.anything());
  });

  it('chemin hors du formulaire : rien n’est placé, l’appelant montre l’alerte', () => {
    const setError = vi.fn();
    const problem = new ApiProblem(403, 'GRANT_EXCEEDS_OWN_RIGHTS', '', [
      { path: 'permissions.ops.debrief', code: 'EXCEEDS_OWN_LEVEL', message: 'ops.debrief' },
    ]);
    expect(applyServerFieldErrors(t, problem, setError, ['roleIds'])).toBe(false);
    expect(setError).not.toHaveBeenCalled();
  });
});
