import { create } from 'zustand';

/**
 * Étape de vérification en cours (décision n° 48) : gardée en mémoire seulement, jamais dans
 * l'adresse ni le stockage (le jeton d'étape vaut un mot de passe validé).
 */
export interface MfaChallenge {
  challengeToken: string;
  channel: 'email' | 'sms';
  /** Adresse masquée (a***n@droppex.com) */
  destination: string;
  /** Fin de l'étape (ms), d'après `expiresIn` du serveur */
  expiresAt: number;
}

export const useLoginFlow = create<{ challenge: MfaChallenge | null }>()(() => ({
  challenge: null,
}));

export const setChallenge = (challenge: MfaChallenge | null) =>
  useLoginFlow.setState({ challenge });
