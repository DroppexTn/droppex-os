/**
 * Machine à états du colis (DAT §12 « Cycle de vie du colis », DS-01 §1, DS-04 §2.2) : la table des
 * transitions est écrite **une seule fois**, ici. Aucun autre code ne modifie la colonne `state`
 * (règle d'or n° 1). Au lot 1, seules la création (EXCR) et la garde « brouillon » servent ; les
 * déclencheurs et contrôles de chaque transition (qui, motif, verrou multi-cartons, code à 5
 * lettres…) seront ajoutés à la table quand leurs modules arriveront (pickup, hub, lastmile…).
 *
 * Décisions intégrées : AV-17 (RET_DEP est une action vers TNT1/TNT2, pas un état ; « Livré Chq » =
 * LIVR + payment_method CHEQUE), AV-21 (rien ne passe en ENCR avant le scan du QR Code Maître),
 * AV-03 (les corrections passent par un événement compensatoire, jamais un effacement).
 */
export const PARCEL_STATES = [
  'EXCR',
  'END',
  'RAM',
  'EDEP',
  'TRNS',
  'RDEP',
  'ENCR',
  'TNT1',
  'TNT2',
  'LIVR',
  'ENCS',
  'PAYE',
  'PRTR',
  'RTRN',
  'REX',
  'ANNL',
  'PERDU',
  'LITIGE_LIVREUR',
] as const;

export type ParcelState = (typeof PARCEL_STATES)[number];

/** DS-01 §1 EXCR : le colis naît en Expédition Créée, brouillon chez le marchand */
export const INITIAL_PARCEL_STATE: ParcelState = 'EXCR';

/** États finaux (DAT §12) : plus aucune transition, PERDU compris */
const FINAL_STATES: readonly ParcelState[] = ['PAYE', 'REX', 'ANNL', 'PERDU'];

/**
 * Transitions du diagramme du DAT §12 (et ses notes : annulation depuis RAM, EDEP, TRNS et RDEP ;
 * PERDU depuis tout état non final après enquête §13.6.1).
 */
const TRANSITIONS: readonly { from: ParcelState; to: ParcelState }[] = [
  { from: 'EXCR', to: 'END' }, // manifeste L… validé
  { from: 'END', to: 'EXCR' }, // RG-OP-02 cas A : détaché du manifeste
  { from: 'END', to: 'RAM' }, // scan du livreur
  { from: 'EXCR', to: 'RAM' }, // RG-OP-02 cas B
  { from: 'RAM', to: 'EDEP' }, // scan au quai
  { from: 'EDEP', to: 'TRNS' }, // sac scellé, navette partie
  { from: 'TRNS', to: 'RDEP' }, // désensaché
  { from: 'EDEP', to: 'ENCR' }, // QR Maître scanné par le livreur (AV-21)
  { from: 'RDEP', to: 'ENCR' },
  { from: 'ENCR', to: 'LIVR' }, // livré
  { from: 'ENCR', to: 'TNT1' }, // retourné dépôt (AV-17)
  { from: 'ENCR', to: 'TNT2' },
  { from: 'TNT1', to: 'ENCR' }, // remis en tournée
  { from: 'TNT2', to: 'ENCR' },
  { from: 'TNT2', to: 'PRTR' }, // 3e échec
  { from: 'ENCR', to: 'PRTR' }, // retour source
  { from: 'LIVR', to: 'ENCS' }, // débrief financier
  { from: 'ENCS', to: 'PAYE' }, // virement
  { from: 'PRTR', to: 'RTRN' }, // lot sur Runsheet, QR Maître scanné
  { from: 'RTRN', to: 'REX' }, // code à 5 lettres
  { from: 'EXCR', to: 'ANNL' }, // annulé
  { from: 'END', to: 'ANNL' },
  { from: 'RAM', to: 'PRTR' }, // annulé dans le réseau
  { from: 'EDEP', to: 'PRTR' },
  { from: 'TRNS', to: 'PRTR' },
  { from: 'RDEP', to: 'PRTR' },
  { from: 'ENCR', to: 'LITIGE_LIVREUR' }, // clôture forcée
];

const allowed = new Set(TRANSITIONS.map((t) => `${t.from}>${t.to}`));

export function canTransition(from: ParcelState, to: ParcelState): boolean {
  if (to === 'PERDU') return !FINAL_STATES.includes(from); // enquête de perte (§13.6.1)
  return allowed.has(`${from}>${to}`);
}

/** DS-03 §5.1 : seul un colis EXCR est un brouillon, modifiable et supprimable par le marchand */
export function isDraft(state: ParcelState): boolean {
  return state === 'EXCR';
}
