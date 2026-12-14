import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ThemePreference = 'light' | 'dark' | 'system';

/** Agence active « toutes » (périmètre global) */
export const ALL_BRANCHES = 'all';

interface PreferencesState {
  /** Thème (guide UI/UX §3.7) : le premier choix suit le système */
  theme: ThemePreference;
  /** Agence active mémorisée : filtre par défaut des listes (guide §5.4) */
  activeBranchId: string;
  /** Menu latéral réduit aux icônes (≥ 768 px), mémorisé sur le poste */
  sidebarCollapsed: boolean;
  setTheme: (theme: ThemePreference) => void;
  setActiveBranchId: (branchId: string) => void;
  toggleSidebar: () => void;
}

/**
 * Réglages locaux du poste (DAT §13 : Zustand pour la session, l'agence active, le thème).
 * Jamais de données du serveur ici : elles restent dans TanStack Query.
 */
export const usePreferences = create<PreferencesState>()(
  persist(
    (set) => ({
      theme: 'system',
      activeBranchId: ALL_BRANCHES,
      sidebarCollapsed: false,
      setTheme: (theme) => set({ theme }),
      setActiveBranchId: (activeBranchId) => set({ activeBranchId }),
      toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
    }),
    { name: 'droppex.backoffice.preferences', version: 1 },
  ),
);
