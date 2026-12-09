import { useBranchesList, type Branch, type Me } from '@droppex/api-client';
import { useMemo } from 'react';
import { ALL_BRANCHES, usePreferences } from '../stores/preferences';

const BRANCHES_STALE_MS = 5 * 60_000;

/** Agences actives (`GET /branches`, lisible par tout utilisateur connecté) */
export function useBranches() {
  return useBranchesList({ query: { staleTime: BRANCHES_STALE_MS } });
}

/** Agences du périmètre de l'utilisateur : toutes s'il est global (DAT §10). */
export function scopeBranches(me: Me, branches: Branch[] | undefined): Branch[] {
  if (!branches) return [];
  if (me.scope.global) return branches;
  const allowed = new Set(me.scope.branchIds);
  return branches.filter((branch) => allowed.has(branch.id));
}

/** Nom d'une agence par son identifiant, pour l'affichage des listes */
export function useBranchLookup(): (id: string | null | undefined) => Branch | undefined {
  const { data } = useBranches();
  const byId = useMemo(() => new Map((data ?? []).map((b) => [b.id, b])), [data]);
  return (id) => (id ? byId.get(id) : undefined);
}

/**
 * Agence active du sélecteur d'en-tête (guide UI/UX §5.4), ramenée au périmètre : une agence hors
 * périmètre ou disparue retombe sur « toutes » (global) ou la première agence du périmètre.
 */
export function useActiveBranch(me: Me): {
  activeBranchId: string | null;
  options: Branch[];
  setActiveBranchId: (id: string) => void;
} {
  const { data } = useBranches();
  const stored = usePreferences((state) => state.activeBranchId);
  const setActiveBranchId = usePreferences((state) => state.setActiveBranchId);
  const options = useMemo(() => scopeBranches(me, data), [me, data]);
  let activeBranchId: string | null = stored;
  if (stored === ALL_BRANCHES || !options.some((b) => b.id === stored)) {
    activeBranchId = me.scope.global ? null : (options[0]?.id ?? null);
  }
  return { activeBranchId, options, setActiveBranchId };
}
