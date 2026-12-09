/** Réglage de la double authentification d'un compte (décision n° 49). */
export const MFA_POLICIES = ['ROLE', 'ENABLED', 'DISABLED'] as const;
export type MfaPolicy = (typeof MFA_POLICIES)[number];

/**
 * Double authentification exigée ? Le rôle donne la valeur par défaut (`ROLE` : un des rôles est marqué
 * `mfa_required`, DAT §10) ; un choix fait à la création (`ENABLED`, `DISABLED`) l'emporte, même si le
 * rôle change ensuite (décision n° 49).
 */
export function isMfaRequired(policy: MfaPolicy, roleRequiresMfa: boolean): boolean {
  if (policy === 'ENABLED') return true;
  if (policy === 'DISABLED') return false;
  return roleRequiresMfa;
}
