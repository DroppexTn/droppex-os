/**
 * Port fourni par le module `accounts` à `identity`, qui ne l'importe pas (`accounts` dépend de
 * `identity` pour le propriétaire, DAT §5) : le compte client d'un marchand, tel que `GET /me` le
 * renvoie au portail (raison sociale et offre, DS-03 et DS-04). `null` si le compte est supprimé.
 */
export interface ClientAccountSummary {
  id: string;
  businessName: string;
  offer: 'LITE' | 'PRO';
}

export interface ClientAccountSummaryReader {
  findClientAccountSummary(accountId: string): Promise<ClientAccountSummary | null>;
}

export const CLIENT_ACCOUNT_SUMMARY = Symbol('CLIENT_ACCOUNT_SUMMARY');
