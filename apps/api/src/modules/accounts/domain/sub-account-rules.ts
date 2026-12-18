// Règles des sous-comptes (boutiques) d'un compte Pro Sender (DS-04 §10.1 et §3.1 ligne 9, DS-03 §1.1 ;
// décisions n° 104 et 105). Fonctions pures : ni NestJS, ni Prisma, ni horloge système.

import type { AccountOffer } from './account-rules.js';

/** Nom commercial d'une boutique : de 2 à 80 caractères (DS-04 §10.1 « nom commercial distinct ») */
export const SUB_ACCOUNT_NAME_MIN = 2;
export const SUB_ACCOUNT_NAME_MAX = 80;

/** Nom tel qu'il est gardé : espaces de bord retirés, espaces intérieurs réduits à un seul */
export function normalizeSubAccountName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

/**
 * Deux noms sont le même nom s'ils ne diffèrent que par la casse ou les espaces (décision n° 104 :
 * « unique dans le compte sans tenir compte de la casse »).
 */
export function sameSubAccountName(a: string, b: string): boolean {
  return (
    normalizeSubAccountName(a).toLocaleLowerCase('fr') ===
    normalizeSubAccountName(b).toLocaleLowerCase('fr')
  );
}

/**
 * DS-03 §1.1 et DAT §10 : les boutiques sont une fonction Pro. Créer, modifier et supprimer demandent
 * l'offre Pro ; au retour en Lite elles restent lisibles mais gelées (décision n° 105).
 */
export function subAccountsWritable(offer: AccountOffer): boolean {
  return offer === 'PRO';
}

/**
 * DS-04 §3.1 ligne 9 « Selon affectation » : un membre de l'équipe Pro affecté à des boutiques
 * (périmètre `SUB_ACCOUNT`) ne voit que celles-là ; sans affectation (gérant « Complet », comptable
 * « Toutes boutiques »), il voit toutes les boutiques du compte.
 */
export function canSeeSubAccount(assignedIds: readonly string[], subAccountId: string): boolean {
  return assignedIds.length === 0 || assignedIds.includes(subAccountId);
}

/** Filtre de la liste pour le même périmètre : `undefined` = toutes les boutiques du compte */
export function visibleSubAccountIds(
  assignedIds: readonly string[],
): readonly string[] | undefined {
  return assignedIds.length === 0 ? undefined : assignedIds;
}
