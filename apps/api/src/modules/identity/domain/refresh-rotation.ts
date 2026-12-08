/** État d'un jeton de renouvellement présenté (une ligne `sessions`). */
export interface RefreshSessionState {
  rotatedAt: Date | null;
  revokedAt: Date | null;
  expiresAt: Date;
}

/**
 * Décision sur un jeton de renouvellement présenté (DAT §10 « Jetons ») :
 * - ROTATE : valide, il est échangé contre un nouveau ;
 * - REUSE_DETECTED : déjà échangé, signe de vol : toute la session (famille) est révoquée ;
 * - REJECT : inconnu, révoqué ou expiré.
 */
export type RefreshDecision = 'ROTATE' | 'REUSE_DETECTED' | 'REJECT';

export function decideRefresh(session: RefreshSessionState | null, now: Date): RefreshDecision {
  if (!session || session.revokedAt) return 'REJECT';
  if (session.rotatedAt) return 'REUSE_DETECTED';
  if (session.expiresAt.getTime() <= now.getTime()) return 'REJECT';
  return 'ROTATE';
}
