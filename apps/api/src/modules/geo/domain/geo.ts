import type { DeliveryDelay } from './delivery-delay.js';

/**
 * Référentiel géographique (DS-02 §2.1 « Table Maîtresse de Découpage Territorial Tunisien »,
 * DS-08 §5.1 « Paramétrage de la Matrice des Circuits », DAT §7 « geo »).
 * Pas de NestJS, de Prisma ni d'horloge ici.
 */

/** Hub central ou agence régionale (DAT §7 `branches.kind`) */
export const BRANCH_KINDS = ['HUB', 'AGENCY'] as const;
export type BranchKind = (typeof BRANCH_KINDS)[number];

/**
 * Zone du circuit (DS-02 §2.1, niveau 4) : A urbaine, B périurbaine, C rurale isolée à jours fixes.
 * Le blocage « zone C fermée » s'applique à l'affectation d'un Runsheet (étape 1), pas ici.
 */
export const CIRCUIT_ZONES = ['A', 'B', 'C'] as const;
export type CircuitZone = (typeof CIRCUIT_ZONES)[number];

/** Jour ISO : 1 = lundi … 7 = dimanche. */
export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;

/** Jours de passage d'un circuit, sans doublon, triés. */
export function normalizeWeekdays(weekdays: readonly number[]): number[] {
  return [...new Set(weekdays)].sort((a, b) => a - b);
}

/** Rattachement stocké d'une délégation (DAT §7). Cohérence agence / circuit : question ouverte n° 32. */
export interface DelegationRouting {
  delegationId: string;
  governorateId: string;
  branchId: string | null;
  defaultCircuitId: string | null;
  /** Délai de livraison de la zone (liste officielle, décision n° 42) */
  delivery: DeliveryDelay;
  /** Zone retirée de la liste officielle */
  archived: boolean;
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
