/**
 * Référentiel géographique (DS-02 §2.1 « Table Maîtresse de Découpage Territorial Tunisien »,
 * DS-08 §5.1 « Paramétrage de la Matrice des Circuits », DAT §7 « geo »).
 * Pas de NestJS, de Prisma ni d'horloge ici.
 */

/** Hub central ou agence régionale (DAT §7 `branches.kind`) */
export const BRANCH_KINDS = ['HUB', 'AGENCY'] as const;
export type BranchKind = (typeof BRANCH_KINDS)[number];

/**
 * Zone du circuit (DS-02 §2.1, niveau 4), qui porte le délai (décision n° 65) : A urbaine quotidienne
 * (J+1, passage 6 j/7), B périurbaine (J+1 / J+2, passage 3 j/7), C rurale éloignée à jours fixes.
 * Le blocage « zone C fermée » s'applique à l'affectation d'un Runsheet (étape 1), pas ici. Jours
 * des zones A et B : question n° 35, donc aucun contrôle des jours par rapport à la zone.
 */
export const CIRCUIT_ZONES = ['A', 'B', 'C'] as const;
export type CircuitZone = (typeof CIRCUIT_ZONES)[number];

/** Jour ISO : 1 = lundi … 7 = dimanche. */
export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;

/** Jours de passage d'un circuit, sans doublon, triés. */
export function normalizeWeekdays(weekdays: readonly number[]): number[] {
  return [...new Set(weekdays)].sort((a, b) => a - b);
}

/**
 * Rattachement d'une délégation : son circuit principal (DS-08 §5.1) et l'agence de ce circuit, seul
 * lien vers une agence (décision n° 65). Circuit supprimé : aucun rattachement (décision n° 69).
 */
export interface DelegationRouting {
  delegationId: string;
  governorateId: string;
  defaultCircuitId: string | null;
  /** Agence du circuit principal ; null sans circuit actif */
  branchId: string | null;
  /** Délégation retirée de la liste officielle */
  archived: boolean;
}

/** Agence d'une délégation : celle de son circuit principal non supprimé (décisions n° 65 et 69). */
export function branchOfCircuit(
  circuit: { branchId: string; deletedAt: Date | null } | null,
): string | null {
  return circuit && circuit.deletedAt === null ? circuit.branchId : null;
}

/**
 * Code lisible d'un gouvernorat ou d'une agence (décision n° 44) : nom complet en MAJUSCULES, sans
 * accent, mots séparés par un tiret bas. « Ben Arous » → BEN_AROUS, « Médenine » → MEDENINE.
 */
export function toCode(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/** Format d'un code de gouvernorat ou d'agence. */
export const READABLE_CODE = /^[A-Z][A-Z0-9_]*$/;
