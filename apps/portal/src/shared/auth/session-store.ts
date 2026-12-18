import { create } from 'zustand';

/** Raison affichée sur l'écran de connexion après une fin de session */
export type SessionNotice =
  | 'SESSION_EXPIRED'
  /** Compte du personnel ou livreur sur le portail (miroir de la décision n° 52) */
  | 'CLIENTS_ONLY'
  | 'PASSWORD_CHANGED'
  | 'SIGNED_OUT'
  /** Trop de PIN faux sur l'écran verrouillé (décision n° 101) */
  | 'SCREEN_LOCK_SIGNED_OUT';

export type SessionStatus = 'checking' | 'authenticated' | 'anonymous';

interface SessionState {
  status: SessionStatus;
  /**
   * Jeton d'accès, gardé **en mémoire seulement** (DAT §10) : jamais dans le stockage du
   * navigateur. Le jeton de renouvellement est dans un cookie HttpOnly.
   */
  accessToken: string | null;
  notice: SessionNotice | null;
}

/** Session du poste ; les données de l'utilisateur (`GET /me`) restent dans TanStack Query. */
export const useSession = create<SessionState>()(() => ({
  status: 'checking',
  accessToken: null,
  notice: null,
}));

export const sessionState = () => useSession.getState();
export const setSession = (patch: Partial<SessionState>) => useSession.setState(patch);
