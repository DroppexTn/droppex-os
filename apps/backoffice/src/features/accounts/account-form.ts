import type {
  Account,
  AccountsCreateBody,
  AccountsUpdateBody,
  DocumentKind,
  FiscalType,
  PayoutMethod,
  SocialNetwork,
} from '@droppex/api-client';
import { SOCIAL_NETWORKS } from '@droppex/api-client';
import {
  AccountsCreateBody as CreateSchema,
  accountsCreateBodyLegalNameMax,
  accountsCreateBodyNoteMax,
  accountsCreateBodyPatenteMax,
  accountsCreateBodyPickupAddressLabelMax,
  accountsCreateBodyPostalCodeMax,
  accountsCreateBodyProductNatureMax,
  accountsCreateBodyRneMax,
  accountsCreateBodySocialLinksItemUrlMax,
  accountsCreateBodySocialLinksMax,
} from '@droppex/api-client/zod';
import type { TFunction } from 'i18next';
import { z } from 'zod';
import { isIsoDate } from '@/shared/date-text';
import { trimmed } from '@/shared/forms/trimmed';
import { millimesToInput, parseAmountToMillimes } from '@/shared/money';
import { formatRib, isValidRib, normalizeRib } from './rib';

export const DOCUMENT_KINDS = [
  'CIN',
  'PATENTE_RNE',
  'RIB',
] as const satisfies readonly DocumentKind[];

/** Décision n° 88 : image exigée selon le type fiscal (CIN ou patente / RNE) */
export const REQUIRED_DOCUMENT: Record<FiscalType, DocumentKind> = {
  INDIVIDUAL: 'CIN',
  COMPANY: 'PATENTE_RNE',
};

/**
 * Pièces proposées selon le type fiscal, la pièce exigée d'abord (décision n° 90) : une personne
 * physique n'a ni raison sociale, ni patente, ni image de patente ou de RNE.
 */
export const DOCUMENT_KINDS_FOR: Record<FiscalType, readonly DocumentKind[]> = {
  INDIVIDUAL: ['CIN'],
  COMPANY: ['PATENTE_RNE', 'CIN'],
};

/** Pièces du compte : celles du type fiscal, puis le RIB en virement (décision n° 91) */
export function documentKindsOf(
  fiscalType: FiscalType,
  payoutMethod: PayoutMethod,
): readonly DocumentKind[] {
  return payoutMethod === 'BANK_TRANSFER'
    ? [...DOCUMENT_KINDS_FOR[fiscalType], 'RIB']
    : DOCUMENT_KINDS_FOR[fiscalType];
}

/** Valeur par défaut du paramètre `accounts.documents_per_kind_max` (décision n° 88) */
export const DOCUMENTS_PER_KIND_MAX = 5;

/** Âge minimal d'un expéditeur personne physique (décision n° 74 : 18 ans révolus) */
export const ADULT_AGE = 18;

/** Jour proposé à l'ouverture du calendrier de la date de naissance (décision n° 92) */
export const BIRTH_DATE_SUGGESTED = '1990-01-01';

/** Vrai si la personne née le `birthDate` a 18 ans révolus le `today` (dates ISO, à Tunis) */
export function isAdult(birthDate: string, today: string): boolean {
  const [by, bm, bd] = birthDate.split('-').map(Number) as [number, number, number];
  const [ty, tm, td] = today.split('-').map(Number) as [number, number, number];
  // Né un 29 février : 18 ans révolus le 1er mars d'une année non bissextile (comme le serveur)
  const leap = (year: number) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const [m, d] = bm === 2 && bd === 29 && !leap(by + ADULT_AGE) ? [3, 1] : [bm, bd];
  const birthday = [by + ADULT_AGE, m, d] as const;
  return (
    ty > birthday[0] ||
    (ty === birthday[0] && (tm > birthday[1] || (tm === birthday[1] && td >= birthday[2])))
  );
}

/**
 * Montants du compte saisis en dinars : coût de livraison de base (colis Petit), coût de retour
 * (décision n° 81) et suppléments de taille Moyen et Grand (décision n° 99)
 */
export const COST_FIELDS = [
  'deliveryCost',
  'returnCost',
  'mediumSupplement',
  'largeSupplement',
] as const;

const optionalText = (max: number) => z.string().trim().max(max);
const localPhone = z.string().regex(/^\d{8}$/);

/**
 * Formulaire d'un compte client (DS-07 §6.1, décisions n° 70 à 88). Un seul schéma pour la
 * création et la modification : `mode: 'edit'` ne contrôle ni l'offre, ni les images, ni l'adresse
 * de ramassage, ni les accès, qui ont leur propre écran. Le serveur reste seul juge.
 * `missingRibDocument` (modification) : le compte, en espèces, n'a aucune pièce RIB ; il ne peut
 * pas passer en virement avant d'en joindre une (décision n° 91).
 */
export function accountSchema(
  t: TFunction,
  mode: 'create' | 'edit',
  today: string,
  missingRibDocument = false,
  /** Décision n° 93 : à la création, un utilisateur à Validation choisit le commercial responsable */
  requireSalesRep = false,
) {
  const shape = CreateSchema.shape;
  return z
    .object({
      offer: z.enum(['LITE', 'PRO']),
      branchId: z.string().min(1, t('ui:form.required')),
      /** Commercial responsable (décision n° 93) ; vide pour un commercial, rattaché d'office */
      salesRepId: z.string(),
      ownerName: trimmed(shape.ownerName),
      businessName: trimmed(shape.businessName),
      legalName: optionalText(accountsCreateBodyLegalNameMax),
      fiscalType: z.enum(['INDIVIDUAL', 'COMPANY']),
      cin: z.string().trim(),
      birthDate: z.string(),
      rne: optionalText(accountsCreateBodyRneMax),
      patente: optionalText(accountsCreateBodyPatenteMax),
      documents: z.object({
        CIN: z.array(z.string()),
        PATENTE_RNE: z.array(z.string()),
        RIB: z.array(z.string()),
      }),
      phone1: localPhone,
      phone2: z.union([z.literal(''), localPhone]),
      // Décision n° 98 : e-mail facultatif
      email: z.union([z.literal(''), trimmed(z.email().max(254))]),
      governorateId: z.string().min(1, t('ui:form.required')),
      delegationId: z.string().min(1, t('ui:form.required')),
      postalCode: optionalText(accountsCreateBodyPostalCodeMax),
      address: trimmed(shape.address),
      pickupSame: z.boolean(),
      pickupAddress: z.object({
        label: optionalText(accountsCreateBodyPickupAddressLabelMax),
        governorateId: z.string(),
        delegationId: z.string(),
        address: z.string().trim(),
      }),
      deliveryCost: z.string(),
      returnCost: z.string(),
      /** Suppléments de taille Moyen et Grand, ajoutés au coût de base (décision n° 99) */
      mediumSupplement: z.string(),
      largeSupplement: z.string(),
      billingMode: z.enum(['DIRECT', 'MONTHLY', 'PREPAID']),
      /** Nombre de livraisons du Pack Prépayé, saisi en texte (DS-07 §3.1, décision n° 97) */
      prepaidBalance: z.string(),
      payoutMethod: z.enum(['CASH', 'BANK_TRANSFER']),
      rib: z.string(),
      clientType: z.enum(['E_COMMERCE', 'B2B', 'C2C']),
      productNature: optionalText(accountsCreateBodyProductNatureMax),
      socialLinks: z
        .array(
          z.object({
            // Décision n° 92 : réseau choisi dans la liste
            network: z.enum(SOCIAL_NETWORKS as [SocialNetwork, ...SocialNetwork[]]),
            url: trimmed(
              z.url({ protocol: /^https?$/ }).max(accountsCreateBodySocialLinksItemUrlMax),
            ),
          }),
        )
        .max(accountsCreateBodySocialLinksMax),
      note: optionalText(accountsCreateBodyNoteMax),
      credentialsDelivery: z.enum(['EMAIL', 'COPY']),
    })
    .superRefine((values, ctx) => {
      const issue = (path: (string | number)[], message: string) =>
        ctx.addIssue({ code: 'custom', path, message });

      // Décisions n° 73 et 74 : pièces légales selon le type fiscal
      if (values.fiscalType === 'INDIVIDUAL') {
        if (!values.cin) issue(['cin'], t('ui:form.required'));
        else if (!/^\d{8}$/.test(values.cin)) issue(['cin'], t('accounts:form.cinFormat'));
        if (!values.birthDate) issue(['birthDate'], t('ui:form.required'));
        else if (!isIsoDate(values.birthDate)) issue(['birthDate'], t('ui:date.invalid'));
        else if (!isAdult(values.birthDate, today)) {
          issue(['birthDate'], t('accounts:form.underage', { age: ADULT_AGE }));
        }
      } else if (!values.rne) {
        issue(['rne'], t('ui:form.required'));
      }

      // Règle d'or n° 2 : coûts et suppléments en dinars à 3 décimales, envoyés en millimes
      for (const field of COST_FIELDS) {
        if (!values[field].trim()) issue([field], t('ui:form.required'));
        else if (parseAmountToMillimes(values[field]) === null) {
          issue([field], t('accounts:form.amountFormat'));
        }
      }

      // DS-07 §3.1, décision n° 97 : nombre de livraisons obligatoire en Pack Prépayé
      if (values.billingMode === 'PREPAID') {
        const text = values.prepaidBalance.trim();
        if (!text) issue(['prepaidBalance'], t('ui:form.required'));
        else if (parsePrepaidBalance(text) === null) {
          issue(['prepaidBalance'], t('accounts:form.prepaidBalanceRange', { max: PREPAID_MAX }));
        }
      }

      // Décision n° 91 : RIB de 20 chiffres à la clé juste, obligatoire en virement
      const transfer = values.payoutMethod === 'BANK_TRANSFER';
      if (transfer) {
        const rib = normalizeRib(values.rib);
        if (!rib) issue(['rib'], t('ui:form.required'));
        else if (!/^\d{20}$/.test(rib)) issue(['rib'], t('accounts:form.ribFormat'));
        else if (!isValidRib(rib)) issue(['rib'], t('accounts:form.ribKey'));
      }

      if (mode === 'create' && requireSalesRep && !values.salesRepId) {
        issue(['salesRepId'], t('accounts:form.salesRepRequired'));
      }

      if (mode === 'edit') {
        // Le RIB s'ajoute dans l'onglet des pièces jointes avant de passer en virement
        if (transfer && missingRibDocument) {
          issue(['payoutMethod'], t('accounts:form.ribDocumentFirst'));
        }
        return;
      }
      // Décisions n° 88 et 91 : au moins une pièce de chaque catégorie exigée
      const required = transfer
        ? [REQUIRED_DOCUMENT[values.fiscalType], 'RIB' as const]
        : [REQUIRED_DOCUMENT[values.fiscalType]];
      for (const kind of required) {
        if (values.documents[kind].length === 0) {
          issue(['documents', kind], t(`accounts:documents.required.${kind}`));
        }
      }
      // Décision n° 87 : adresse de ramassage obligatoire
      if (!values.pickupSame) {
        const pickup = values.pickupAddress;
        if (!pickup.governorateId) issue(['pickupAddress', 'governorateId'], t('ui:form.required'));
        if (!pickup.delegationId) issue(['pickupAddress', 'delegationId'], t('ui:form.required'));
        if (!pickup.address) issue(['pickupAddress', 'address'], t('ui:form.required'));
        else if (pickup.address.length < 3) {
          issue(['pickupAddress', 'address'], t('ui:form.minLength', { count: 3 }));
        }
      }
    });
}

export type AccountFormValues = z.infer<ReturnType<typeof accountSchema>>;

export const EMPTY_ACCOUNT: AccountFormValues = {
  // Décision n° 72 : Lite par défaut
  offer: 'LITE',
  branchId: '',
  salesRepId: '',
  ownerName: '',
  businessName: '',
  legalName: '',
  fiscalType: 'INDIVIDUAL',
  cin: '',
  birthDate: '',
  rne: '',
  patente: '',
  documents: { CIN: [], PATENTE_RNE: [], RIB: [] },
  phone1: '',
  phone2: '',
  email: '',
  governorateId: '',
  delegationId: '',
  postalCode: '',
  address: '',
  pickupSame: true,
  pickupAddress: { label: '', governorateId: '', delegationId: '', address: '' },
  deliveryCost: '',
  returnCost: '',
  mediumSupplement: '',
  largeSupplement: '',
  billingMode: 'DIRECT',
  prepaidBalance: '',
  payoutMethod: 'CASH',
  rib: '',
  clientType: 'E_COMMERCE',
  productNature: '',
  socialLinks: [],
  note: '',
  credentialsDelivery: 'EMAIL',
};

/** Fiche lue → valeurs du formulaire de modification */
export function fromAccount(account: Account): AccountFormValues {
  const local = (phone: string | null) => phone?.replace(/^\+216/, '') ?? '';
  return {
    ...EMPTY_ACCOUNT,
    offer: account.offer,
    branchId: account.branchId,
    salesRepId: account.salesRep?.id ?? '',
    ownerName: account.ownerName,
    businessName: account.businessName,
    legalName: account.legalName ?? '',
    fiscalType: account.fiscalType,
    cin: account.cin ?? '',
    birthDate: account.birthDate ?? '',
    rne: account.rne ?? '',
    patente: account.patente ?? '',
    phone1: local(account.phone1),
    phone2: local(account.phone2),
    email: account.email ?? '',
    governorateId: account.governorateId,
    delegationId: account.delegationId,
    postalCode: account.postalCode ?? '',
    address: account.address,
    deliveryCost: millimesToInput(account.deliveryCostMillimes),
    returnCost: millimesToInput(account.returnCostMillimes),
    mediumSupplement: millimesToInput(account.mediumSupplementMillimes),
    largeSupplement: millimesToInput(account.largeSupplementMillimes),
    billingMode: account.billingMode,
    prepaidBalance: account.prepaidBalance === null ? '' : String(account.prepaidBalance),
    payoutMethod: account.payoutMethod,
    rib: account.rib ? formatRib(account.rib) : '',
    clientType: account.clientType,
    productNature: account.productNature ?? '',
    socialLinks: account.socialLinks.map(({ network, url }) => ({ network, url })),
    note: account.note ?? '',
  };
}

/** Champs de la fiche, au format de l'API (vide → `null`, téléphones en +216, coûts en millimes) */
export function accountFields(values: AccountFormValues) {
  const individual = values.fiscalType === 'INDIVIDUAL';
  const orNull = (text: string) => text.trim() || null;
  return {
    branchId: values.branchId,
    ownerName: values.ownerName.trim(),
    businessName: values.businessName.trim(),
    // Décision n° 90 : ni raison sociale ni patente pour une personne physique
    legalName: individual ? null : orNull(values.legalName),
    fiscalType: values.fiscalType,
    // Décision n° 73 : CIN et date de naissance pour une personne physique, RNE pour une personne morale
    cin: individual ? orNull(values.cin) : null,
    birthDate: individual ? orNull(values.birthDate) : null,
    rne: individual ? null : orNull(values.rne),
    patente: individual ? null : orNull(values.patente),
    phone1: `+216${values.phone1}`,
    phone2: values.phone2 ? `+216${values.phone2}` : null,
    // Décision n° 98 : vide → null (sans e-mail, connexion par le téléphone 1)
    email: values.email.trim().toLowerCase() || null,
    governorateId: values.governorateId,
    delegationId: values.delegationId,
    postalCode: orNull(values.postalCode),
    address: values.address.trim(),
    deliveryCostMillimes: parseAmountToMillimes(values.deliveryCost) ?? 0,
    returnCostMillimes: parseAmountToMillimes(values.returnCost) ?? 0,
    mediumSupplementMillimes: parseAmountToMillimes(values.mediumSupplement) ?? 0,
    largeSupplementMillimes: parseAmountToMillimes(values.largeSupplement) ?? 0,
    billingMode: values.billingMode,
    // Décision n° 97 : en Pack Prépayé seulement
    prepaidBalance:
      values.billingMode === 'PREPAID' ? parsePrepaidBalance(values.prepaidBalance) : null,
    payoutMethod: values.payoutMethod,
    // Décision n° 91 : RIB en virement seulement, en chiffres
    rib: values.payoutMethod === 'BANK_TRANSFER' ? normalizeRib(values.rib) || null : null,
    clientType: values.clientType,
    productNature: orNull(values.productNature),
    socialLinks: values.socialLinks.map(({ network, url }) => ({
      network,
      url: url.trim(),
    })),
    note: orNull(values.note),
  } satisfies Omit<AccountsUpdateBody, 'version'>;
}

/**
 * Remise des accès réellement choisie (décisions n° 70 et 98) : sans e-mail, les accès ne peuvent
 * être que copiés.
 */
export function effectiveDelivery(
  values: Pick<AccountFormValues, 'email' | 'credentialsDelivery'>,
): AccountFormValues['credentialsDelivery'] {
  return values.email.trim() ? values.credentialsDelivery : 'COPY';
}

/** Corps de `POST /accounts` (décisions n° 70, 87, 88) */
export function createBody(values: AccountFormValues): AccountsCreateBody {
  const fields = accountFields(values);
  // Décision n° 93 : omis pour un commercial, qui en est responsable d'office
  const salesRepId = values.salesRepId || undefined;
  const pickup = values.pickupSame
    ? { address: fields.address, delegationId: fields.delegationId }
    : {
        address: values.pickupAddress.address.trim(),
        delegationId: values.pickupAddress.delegationId,
      };
  const label = values.pickupAddress.label.trim();
  return {
    ...fields,
    offer: values.offer,
    ...(salesRepId && { salesRepId }),
    pickupAddress: { ...pickup, ...(label && { label }) },
    documents: documentKindsOf(values.fiscalType, values.payoutMethod).flatMap((kind) =>
      values.documents[kind].map((fileId) => ({ kind, fileId })),
    ),
    // Décision n° 47 : messages aux clients en français par défaut
    locale: 'fr',
    credentialsDelivery: effectiveDelivery(values),
  };
}

/**
 * Corps de `PATCH /accounts/{id}` : seuls les champs réellement changés par rapport à la fiche lue
 * partent, avec sa `version` ; `null` si rien n'a changé.
 */
export function updateBody(values: AccountFormValues, account: Account): AccountsUpdateBody | null {
  const next = accountFields(values);
  const before = accountFields(fromAccount(account));
  const changed = Object.fromEntries(
    Object.entries(next).filter(
      ([key, value]) =>
        JSON.stringify(value) !== JSON.stringify(before[key as keyof typeof before]),
    ),
  );
  // Décision n° 93 : commercial responsable changé (Validation seulement, champ verrouillé sinon)
  if (values.salesRepId && values.salesRepId !== (account.salesRep?.id ?? '')) {
    changed.salesRepId = values.salesRepId;
  }
  if (Object.keys(changed).length === 0) return null;
  return { ...changed, version: account.version };
}

/** Plus grand pack accepté par le serveur (décision n° 97) */
export const PREPAID_MAX = 100_000;

/** Nombre de livraisons saisi (« 1 000 » permis) → entier de 1 à {@link PREPAID_MAX}, sinon `null` */
export function parsePrepaidBalance(text: string): number | null {
  const digits = text.replace(/[\s\u00a0\u202f]/g, '');
  if (!/^\d+$/.test(digits)) return null;
  const value = Number(digits);
  return value >= 1 && value <= PREPAID_MAX ? value : null;
}

/** Champs du formulaire qui peuvent recevoir une erreur du serveur (`errors[].path`) */
export const SERVER_FIELDS = [
  'branchId',
  'salesRepId',
  'ownerName',
  'businessName',
  'legalName',
  'fiscalType',
  'cin',
  'birthDate',
  'rne',
  'patente',
  'documents.CIN',
  'documents.PATENTE_RNE',
  'documents.RIB',
  'phone1',
  'phone2',
  'email',
  'governorateId',
  'delegationId',
  'postalCode',
  'address',
  'pickupAddress.label',
  'pickupAddress.delegationId',
  'pickupAddress.address',
  'deliveryCost',
  'returnCost',
  'mediumSupplement',
  'largeSupplement',
  'prepaidBalance',
  'payoutMethod',
  'rib',
  'productNature',
  'note',
] as const;

/** Chemins du serveur qui ne portent pas le nom du champ du formulaire */
export const SERVER_PATHS: Record<string, string> = {
  deliveryCostMillimes: 'deliveryCost',
  returnCostMillimes: 'returnCost',
  mediumSupplementMillimes: 'mediumSupplement',
  largeSupplementMillimes: 'largeSupplement',
};

/** Codes du serveur sans `errors[]` qui concernent un champ précis */
export const CODE_TO_FIELD: Record<string, (typeof SERVER_FIELDS)[number]> = {
  BRANCH_NOT_FOUND: 'branchId',
  ACCOUNT_SALES_REP_FORBIDDEN: 'salesRepId',
  ACCOUNT_DELEGATION_MISMATCH: 'delegationId',
  DELEGATION_NOT_FOUND: 'delegationId',
  // Décision n° 98 : accès par e-mail demandés sans e-mail
  CREDENTIALS_EMAIL_MISSING: 'email',
};
