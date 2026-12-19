/**
 * Contenu du QR Code du bordereau (DS-06 §7.1 : « Référence S… + Montant COD + Téléphone + Type
 * Service », lu hors réseau par l'application Livreur ; décision n° 117). Format versionné, une ligne,
 * champs séparés par `|` :
 *
 *     DPX1|<référence de l'étiquette>|<COD en millimes>|<téléphone 1>|<service>
 *
 * La référence est celle imprimée sur l'étiquette (S…, S…-n/N ou E…), le COD est en millimes
 * entiers (règle d'or n° 2), le service est le code de l'API (`DELIVERY`, `DELIVERY_EXCHANGE`).
 * Un format nouveau prendra `DPX2` : l'application lit le préfixe avant le reste.
 */
export const LABEL_QR_VERSION = 'DPX1';

export function labelQrPayload(input: {
  ref: string;
  codMillimes: bigint | number;
  phone1: string;
  service: string;
}): string {
  return [LABEL_QR_VERSION, input.ref, String(input.codMillimes), input.phone1, input.service].join(
    '|',
  );
}
