/**
 * 2FA proposée à la création d'un compte (décision n° 55) : activée si un des rôles choisis est sensible
 * (`mfa_required`, réglable sur le rôle, décision n° 56 ; rôles livrés sensibles : Super Admin, Caissier
 * général, Finance, Gestionnaire Parc, Directeur Commercial, RH). Ce n'est qu'une valeur par défaut : la
 * 2FA est ensuite celle du compte (`users.mfa_enabled`), et un changement de rôle ne la modifie pas.
 */
export function defaultMfaFor(roles: readonly { mfaRequired: boolean }[]): boolean {
  return roles.some((role) => role.mfaRequired);
}
