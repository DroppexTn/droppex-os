import { code128Svg, qrSvg } from '../../../core/documents/barcodes.js';
import { documentFontFaces, droppexLogoDataUri } from '../../../core/documents/document-assets.js';
import { html, trusted, type SafeHtml } from '../../../core/documents/html.js';
import { labelQrPayload } from '../domain/label-qr.js';
import { labelSlots, paginate, type LabelFormat, type LabelSlot } from '../domain/label-sheets.js';

/**
 * Gabarit HTML du bordereau (DAT §4 « un seul moyen pour environ 15 modèles HTML » ; DS-03 §5.1,
 * DS-04 §5 ; décisions n° 117 et 118). Une même case, mise à l'échelle par le CSS selon le format :
 * A4 (1 par page), A4 éco 2 (deux cases en largeur, contenu sur deux colonnes) et A4 éco 4 (quart
 * de page, la référence). Imprimé en français, comme les codes métier (DS-01) ; la mention de casse
 * reste en arabe (décision n° 118).
 *
 * Contenu tiré des SFD : référence et code-barres (DS-01 §2), QR (DS-06 §7.1), **taille P/M/G en
 * très gros** (DS-02 §3.6, DS-08 §3), carton n/N (DS-04 §5.2), ouverture autorisée Oui/Non, Fragile
 * et créneau (DS-04 §4.1.4), boutique et logo (DS-04 §10), talon E… (DS-10 §5.2), COD à encaisser
 * (DS-03 §4.2). Ajouts de la décision n° 118 : code de l'agence de destination, transporteur,
 * cases de tentatives et mention de casse.
 */

export interface LabelParcel {
  ref: string;
  createdAt: Date;
  codMillimes: bigint;
  recipientName: string;
  phone1: string;
  phone2: string | null;
  governorateName: string;
  delegationName: string;
  addressNote: string;
  size: 'P' | 'M' | 'G' | 'TG';
  service: 'DELIVERY' | 'DELIVERY_EXCHANGE' | 'PICKUP_RETURN';
  cartonsCount: number;
  exchange: { ref: string; description: string } | null;
  goodsTypeName: string;
  remark: string | null;
  /** Champs Pro (DS-04 §4.1), imprimés pour un compte Pro seulement */
  pro: {
    orderId: string | null;
    openingAllowed: boolean | null;
    fragile: boolean;
    timeSlot: 'MORNING' | 'AFTERNOON' | null;
  } | null;
  /** Code de l'agence de livraison (décision n° 118) ; `null` sans circuit (question n° 115) */
  destBranchCode: string | null;
  shipper: {
    name: string;
    /** Logo de la boutique (DS-04 §10), en `data:` */
    logoDataUri: string | null;
    phone: string;
    address: string;
  };
}

export interface LabelDocument {
  format: LabelFormat;
  parcels: readonly LabelParcel[];
  carrier: { legalName: string; rc: string; patente: string; address: string };
  disclaimer: string;
}

const SIZE_NAMES: Record<LabelParcel['size'], string> = {
  P: 'Petit',
  M: 'Moyen',
  G: 'Grand',
  TG: 'Très grand',
};

const SERVICE_NAMES: Record<LabelParcel['service'], string> = {
  DELIVERY: 'Livraison',
  DELIVERY_EXCHANGE: 'Livraison + Échange',
  PICKUP_RETURN: 'Récupération',
};

const TIME_SLOT_NAMES = { MORNING: 'Matin 08h-13h', AFTERNOON: 'Après-midi 13h-18h' } as const;

/** Montant en millimes → « 1 420,000 DT » (guide UI/UX §8), calcul sur l'entier seulement */
export function formatDinars(millimes: bigint): string {
  const negative = millimes < 0n;
  const absolute = negative ? -millimes : millimes;
  const integer = (absolute / 1000n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f');
  const rest = (absolute % 1000n).toString().padStart(3, '0');
  return `${negative ? '−' : ''}${integer},${rest} DT`;
}

const dateFormat = new Intl.DateTimeFormat('fr-TN', {
  timeZone: 'Africa/Tunis',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

/** Document HTML complet du lot : une page par groupe de cases (1, 2 ou 4) */
export function renderLabelDocument(doc: LabelDocument): string {
  const slots = labelSlots(doc.parcels);
  const pages = paginate(slots, doc.format);
  const body = pages.map(
    (page) => html`<section class="page">${page.map((slot) => renderSlot(slot, doc))}</section>`,
  );
  return html`<!DOCTYPE html>
    <html lang="fr">
      <head>
        <meta charset="utf-8" />
        <title>Bordereaux Droppex</title>
        <style>
          ${documentFontFaces()}${STYLES}
        </style>
      </head>
      <body class="${FORMAT_CLASS[doc.format]}">
        ${body}
      </body>
    </html>`.value;
}

const FORMAT_CLASS: Record<LabelFormat, string> = {
  A4: 'f-a4',
  A4_ECO_2: 'f-eco2',
  A4_ECO_4: 'f-eco4',
};

function renderSlot(slot: LabelSlot, doc: LabelDocument): SafeHtml {
  const parcel = doc.parcels[slot.parcelIndex]!;
  return slot.kind === 'PARCEL'
    ? renderParcelLabel(slot, parcel, doc)
    : renderExchangeStub(slot, parcel);
}

function renderParcelLabel(
  slot: Extract<LabelSlot, { kind: 'PARCEL' }>,
  parcel: LabelParcel,
  doc: LabelDocument,
): SafeHtml {
  const multi = slot.carton.total > 1;
  const qr = labelQrPayload({
    ref: slot.ref,
    codMillimes: parcel.codMillimes,
    phone1: parcel.phone1,
    service: parcel.service,
  });
  const pro = parcel.pro;
  const flags: SafeHtml[] = [
    html`<span class="flag ${parcel.service === 'DELIVERY_EXCHANGE' ? 'flag-strong' : ''}"
      >${SERVICE_NAMES[parcel.service]}</span
    >`,
  ];
  if (pro?.fragile) flags.push(html`<span class="flag flag-strong">⚠ Fragile</span>`);
  if (pro && pro.openingAllowed !== null) {
    flags.push(
      html`<span class="flag"
        >Ouverture autorisée : <b>${pro.openingAllowed ? 'Oui' : 'Non'}</b></span
      >`,
    );
  }
  if (pro?.timeSlot) flags.push(html`<span class="flag">${TIME_SLOT_NAMES[pro.timeSlot]}</span>`);

  return html`<article class="label">
    <header class="head">
      <img class="brand" src="${trusted(droppexLogoDataUri())}" alt="Droppex" />
      <div class="head-title">
        <span>Bordereau d’expédition</span
        ><small>Créé le ${dateFormat.format(parcel.createdAt)}</small>
      </div>
      ${multi ? html`<div class="carton"><small>Carton</small><b>${slot.carton.index}/${slot.carton.total}</b></div>` : null}
    </header>
    <div class="codes">
      <div class="barcode">
        ${code128Svg(slot.ref)}
        <div class="ref">${slot.ref}</div>
      </div>
      <div class="qr">${qrSvg(qr)}</div>
    </div>
    <div class="big">
      <div class="big-box size">
        <small>Taille</small><b>${parcel.size}</b><span>${SIZE_NAMES[parcel.size]}</span>
      </div>
      <div class="big-box branch">
        <small>Agence de destination</small
        ><b style="--len:${Math.max(4, (parcel.destBranchCode ?? '').length)}"
          >${parcel.destBranchCode ?? '—'}</b
        >
      </div>
    </div>
    <div class="flags">${flags}</div>
    <div class="cols">
      <section class="block recipient">
        <h2>Destinataire</h2>
        <p class="name">${parcel.recipientName}</p>
        <p class="phones">${parcel.phone1}${parcel.phone2 ? html` · ${parcel.phone2}` : null}</p>
        <p class="place">${parcel.governorateName} — ${parcel.delegationName}</p>
        <p class="note">${parcel.addressNote}</p>
      </section>
      <section class="block shipper">
        <h2>Expéditeur</h2>
        <div class="shipper-row">
          ${parcel.shipper.logoDataUri ? html`<img class="shop-logo" src="${trusted(parcel.shipper.logoDataUri)}" alt="" />` : null}
          <div>
            <p class="name">${parcel.shipper.name}</p>
            <p>${parcel.shipper.phone}</p>
            <p class="note">${parcel.shipper.address}</p>
          </div>
        </div>
      </section>
      <section class="cod">
        <small>Montant à encaisser (COD)</small>
        <b>${formatDinars(parcel.codMillimes)}</b>
      </section>
      <section class="block details">
        <p><span>Marchandise :</span> ${parcel.goodsTypeName}</p>
        ${pro?.orderId ? html`<p><span>Commande :</span> ${pro.orderId}</p>` : null}
        ${parcel.exchange ? html`<p><span>Échange :</span> ${parcel.exchange.ref} — ${parcel.exchange.description}</p>` : null}
        ${parcel.remark ? html`<p class="note"><span>Remarque :</span> ${parcel.remark}</p>` : null}
      </section>
      <footer class="foot">
        <div class="attempts"><small>Tentatives</small><i></i><i></i><i></i></div>
        <div class="stamp"><small>Cachet</small></div>
        <div class="carrier">
          <b>Transporteur : ${doc.carrier.legalName}</b>
          <span>RC ${doc.carrier.rc} · Patente ${doc.carrier.patente}</span>
          <span>${doc.carrier.address}</span>
        </div>
      </footer>
      ${doc.disclaimer ? html`<p class="disclaimer" dir="rtl" lang="ar">${doc.disclaimer}</p>` : null}
    </div>
  </article>`;
}

/** Talon d'échange E… (DS-10 §5.2 : « Talon Détachable Autocollant », article à récupérer) */
function renderExchangeStub(
  slot: Extract<LabelSlot, { kind: 'EXCHANGE' }>,
  parcel: LabelParcel,
): SafeHtml {
  const qr = labelQrPayload({
    ref: slot.ref,
    codMillimes: 0n,
    phone1: parcel.phone1,
    service: parcel.service,
  });
  return html`<article class="label exchange">
    <header class="head">
      <img class="brand" src="${trusted(droppexLogoDataUri())}" alt="Droppex" />
      <div class="head-title">
        <span>Talon d’échange — retour</span><small>À coller sur l’article récupéré</small>
      </div>
    </header>
    <div class="codes">
      <div class="barcode">
        ${code128Svg(slot.ref)}
        <div class="ref">${slot.ref}</div>
      </div>
      <div class="qr">${qrSvg(qr)}</div>
    </div>
    <section class="block article">
      <h2>Article à récupérer</h2>
      <p class="name">${slot.description}</p>
    </section>
    <div class="cols">
      <section class="block">
        <h2>Chez le destinataire</h2>
        <p class="name">${parcel.recipientName}</p>
        <p>${parcel.phone1}</p>
        <p class="place">${parcel.governorateName} — ${parcel.delegationName}</p>
      </section>
      <section class="block">
        <h2>Retour à l’expéditeur</h2>
        <p class="name">${parcel.shipper.name}</p>
        <p>${parcel.shipper.phone}</p>
      </section>
      <section class="block details">
        <p><span>Colis aller :</span> ${slot.parcelRef}</p>
      </section>
    </div>
  </article>`;
}

/**
 * Mise en page. L'unité `--u` vaut 1 mm dans le quart d'A4 (A4 éco 4, la case de référence),
 * 2 mm en A4 (même proportion, deux fois plus grande) ; l'A4 éco 2 garde l'échelle du quart mais
 * range le contenu sur deux colonnes (case deux fois plus large que haute).
 */
const STYLES = trusted(`
@page { size: A4; margin: 6mm; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { font-family: 'Inter', 'Noto Sans Arabic', sans-serif; color: #111; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.f-a4 { --u: 1.96mm; }
.f-eco2 { --u: 1.25mm; }
.f-eco4 { --u: 1mm; }
.page { width: 198mm; height: 285mm; display: grid; gap: 0; page-break-after: always; break-after: page; overflow: hidden; }
.page:last-child { page-break-after: auto; break-after: auto; }
.f-a4 .page { grid-template: 1fr / 1fr; }
.f-eco2 .page { grid-template: repeat(2, 142.5mm) / 1fr; }
.f-eco4 .page { grid-template: repeat(2, 142.5mm) / repeat(2, 99mm); }
.label { position: relative; overflow: hidden; padding: calc(var(--u) * 3); border: 0.3mm dashed #9ca3af; display: flex; flex-direction: column; gap: calc(var(--u) * 1.6); font-size: calc(var(--u) * 2.6); line-height: 1.25; }
.f-eco2 .label { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); grid-auto-rows: min-content; column-gap: calc(var(--u) * 4); align-content: start; }
.f-eco2 .label > .cols { grid-column: 2; grid-row: 1 / span 6; }
.f-eco2 .label > :not(.cols) { grid-column: 1; }
.cols { display: flex; flex-direction: column; gap: calc(var(--u) * 1.6); min-height: 0; }
.head { display: flex; align-items: center; gap: calc(var(--u) * 2); border-bottom: calc(var(--u) * 0.5) solid #ea580c; padding-bottom: calc(var(--u) * 1.2); }
.brand { height: calc(var(--u) * 6); width: auto; }
.head-title { flex: 1; display: flex; flex-direction: column; }
.head-title span { font-weight: 700; font-size: calc(var(--u) * 3.2); }
.head-title small, small { font-size: calc(var(--u) * 2.1); color: #4b5563; font-weight: 500; }
.carton { display: flex; flex-direction: column; align-items: center; border: calc(var(--u) * 0.5) solid #111; border-radius: calc(var(--u) * 1); padding: 0 calc(var(--u) * 1.5); }
.carton b { font-size: calc(var(--u) * 6); line-height: 1; font-weight: 800; }
.codes { display: flex; gap: calc(var(--u) * 2); align-items: stretch; }
.barcode { flex: 1; display: flex; flex-direction: column; min-width: 0; }
.barcode svg { width: 100%; height: calc(var(--u) * 13); display: block; }
.ref { font-family: 'JetBrains Mono', monospace; font-weight: 700; font-size: calc(var(--u) * 4); letter-spacing: 0.04em; text-align: center; margin-top: calc(var(--u) * 0.6); white-space: nowrap; }
.qr svg { width: calc(var(--u) * 19); height: calc(var(--u) * 19); display: block; }
.big { display: flex; gap: calc(var(--u) * 2); }
.big-box { border: calc(var(--u) * 0.6) solid #111; border-radius: calc(var(--u) * 1.2); display: flex; flex-direction: column; align-items: center; justify-content: center; padding: calc(var(--u) * 0.6) calc(var(--u) * 1.5); }
.big-box b { font-size: calc(var(--u) * 12); line-height: 1; font-weight: 900; }
.size { background: #111; color: #fff; min-width: calc(var(--u) * 24); }
.size small, .size span { color: #fff; }
.size span { font-size: calc(var(--u) * 2.4); font-weight: 600; }
.branch { flex: 1; min-width: 0; container-type: inline-size; }
/* Code entier, jamais coupé (tri) : la police suit la largeur de la case et la longueur du code
   (--len, en caractères ; une capitale grasse fait environ 0,75 em) */
.branch b { font-size: min(calc(var(--u) * 10), calc(122cqw / var(--len))); letter-spacing: 0.02em; white-space: nowrap; }
.flags { display: flex; flex-wrap: wrap; gap: calc(var(--u) * 1); }
.flag { border: calc(var(--u) * 0.3) solid #111; border-radius: calc(var(--u) * 5); padding: calc(var(--u) * 0.3) calc(var(--u) * 1.6); font-size: calc(var(--u) * 2.3); font-weight: 600; }
.flag-strong { background: #111; color: #fff; }
.block { border: calc(var(--u) * 0.3) solid #d1d5db; border-radius: calc(var(--u) * 1); padding: calc(var(--u) * 1) calc(var(--u) * 1.6); }
.block h2 { font-size: calc(var(--u) * 2.1); text-transform: uppercase; letter-spacing: 0.06em; color: #ea580c; font-weight: 700; margin-bottom: calc(var(--u) * 0.4); }
.block .name { font-weight: 700; font-size: calc(var(--u) * 3.2); }
.phones { font-family: 'JetBrains Mono', monospace; font-weight: 700; font-size: calc(var(--u) * 3.2); }
.place { font-weight: 600; }
.note { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; }
.shipper .note { -webkit-line-clamp: 2; }
.shipper-row { display: flex; gap: calc(var(--u) * 1.6); align-items: center; }
.shop-logo { width: calc(var(--u) * 9); height: calc(var(--u) * 9); object-fit: contain; border-radius: calc(var(--u) * 1); }
.cod { display: flex; justify-content: space-between; align-items: center; background: #fff7ed; border: calc(var(--u) * 0.6) solid #ea580c; border-radius: calc(var(--u) * 1.2); padding: calc(var(--u) * 1) calc(var(--u) * 2); }
.cod b { font-size: calc(var(--u) * 5.6); font-weight: 800; font-variant-numeric: tabular-nums; }
.details p { font-size: calc(var(--u) * 2.4); }
.details span { color: #4b5563; }
.foot { display: flex; gap: calc(var(--u) * 1.6); align-items: stretch; margin-top: auto; }
.attempts { display: flex; align-items: center; gap: calc(var(--u) * 1); }
.attempts i { display: block; width: calc(var(--u) * 4.5); height: calc(var(--u) * 4.5); border: calc(var(--u) * 0.4) solid #ea580c; }
.stamp { width: calc(var(--u) * 16); min-height: calc(var(--u) * 10); align-self: center; border: calc(var(--u) * 0.3) dashed #9ca3af; border-radius: calc(var(--u) * 1); padding: calc(var(--u) * 0.5); }
.carrier { flex: 1; display: flex; flex-direction: column; font-size: calc(var(--u) * 1.9); color: #374151; min-width: 0; }
.carrier b { color: #111; }
.disclaimer { font-family: 'Noto Sans Arabic', sans-serif; font-weight: 600; font-size: calc(var(--u) * 2.4); text-align: center; }
.exchange { background: repeating-linear-gradient(135deg, #fff, #fff 3mm, #fff7ed 3mm, #fff7ed 6mm); }
.exchange .block { background: #fff; }
.article .name { font-size: calc(var(--u) * 3.8); }
`);
