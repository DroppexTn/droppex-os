/**
 * Port fourni par le module `identity` (le socle et `geo` ne dépendent d'aucun module, DAT §5) :
 * nombre de comptes non supprimés qui ont une agence dans leur périmètre. Avant de supprimer une
 * agence, `geo` vérifie qu'aucun compte n'y est rattaché (décision n° 68).
 */
export interface BranchAccountUsage {
  countAccountsInBranch(branchId: string): Promise<number>;
}

export const BRANCH_ACCOUNT_USAGE = Symbol('BRANCH_ACCOUNT_USAGE');
