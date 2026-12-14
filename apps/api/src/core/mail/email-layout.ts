import { readFileSync } from 'node:fs';
import { emailTexts, escapeHtml } from '../i18n/emails.js';
import type { Locale } from '../i18n/locale.js';
import type { MailAttachment } from './mail-sender.js';

/**
 * Gabarit commun des e-mails de la plateforme : carte blanche sur fond gris clair, barre et bouton
 * orange Droppex, signature avec le logo, le prix « Delivery Award 2023 », l'adresse et le téléphone.
 * Couleurs et polices du thème du back-office (`packages/ui/src/styles/globals.css`).
 *
 * Tout e-mail passe par `renderEmail` : jamais de HTML écrit à la main dans un module. Les textes
 * reçus sont bruts, le gabarit les échappe tous. Écrit pour les clients de messagerie : tableaux,
 * styles en ligne, images jointes (`cid:`), largeur 600 px, pleine largeur sur mobile.
 */

/** Coordonnées imprimées dans la signature (les libellés sont dans `emails.json`, modèle `layout`). */
export const DROPPEX_CONTACT = { phone: '+216 31 122 619', phoneHref: '+21631122619' } as const;

export type EmailBlock =
  /** Paragraphe de texte. */
  | { kind: 'paragraph'; text: string }
  /** Code à recopier (connexion), grand, en chasse fixe. */
  | { kind: 'code'; value: string }
  /** Libellé et valeur à recopier (identifiant, mot de passe) ; `accent` : valeur en orange. */
  | { kind: 'field'; label: string; value: string; accent?: boolean }
  /** Bouton d'action principal. */
  | { kind: 'button'; label: string; url: string }
  /** Mise en garde (sécurité), en encadré. */
  | { kind: 'notice'; text: string };

export interface EmailContent {
  locale: Locale;
  /** Objet du message, repris dans `<title>`. */
  subject: string;
  /** Titre affiché en tête de la carte. */
  title: string;
  /** Aperçu montré par la messagerie à côté de l'objet. */
  preheader: string;
  blocks: EmailBlock[];
}

export interface RenderedEmail {
  html: string;
  text: string;
  attachments: MailAttachment[];
}

const COLORS = {
  page: '#f8fafc',
  card: '#ffffff',
  border: '#e2e8f0',
  title: '#0f172a',
  text: '#334155',
  muted: '#64748b',
  primary: '#EA580C',
  fieldBg: '#f8fafc',
  noticeBg: '#fff7ed',
} as const;
const FONT = `Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif`;
const MONO = `'JetBrains Mono',SFMono-Regular,Consolas,'Liberation Mono',Menlo,monospace`;

/** Images de la marque, jointes au message et appelées par `cid:` (aucun hébergement public). */
const IMAGES = {
  logo: { cid: 'droppex-logo', filename: 'droppex-logo.png' },
  award: { cid: 'droppex-award', filename: 'delivery-award-2023.png' },
} as const;

// `src/core/mail` comme `dist/core/mail` : `apps/api/assets/email` (le Dockerfile copie `assets/`)
const ASSETS_DIR = new URL('../../../assets/email/', import.meta.url);
let imageCache: MailAttachment[] | undefined;

function brandImages(): MailAttachment[] {
  imageCache ??= Object.values(IMAGES).map(({ cid, filename }) => ({
    cid,
    filename,
    contentType: 'image/png',
    content: readFileSync(new URL(filename, ASSETS_DIR)),
  }));
  return imageCache;
}

export function renderEmail(content: EmailContent): RenderedEmail {
  const layout = emailTexts('layout', content.locale, { phone: DROPPEX_CONTACT.phone });
  return {
    html: renderHtml(content, layout),
    text: renderText(content, layout),
    attachments: brandImages(),
  };
}

function renderHtml(content: EmailContent, layout: Record<string, string>): string {
  const rtl = content.locale === 'ar';
  const dir = rtl ? 'rtl' : 'ltr';
  const align = rtl ? 'right' : 'left';
  const e = escapeHtml;
  const blocks = content.blocks.map((block) => renderBlock(block, align)).join('');

  return `<!DOCTYPE html>
<html lang="${content.locale}" dir="${dir}" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no,address=no,email=no,date=no">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${e(content.subject)}</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
<style>
body{margin:0;padding:0;width:100%!important;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}
table{border-collapse:collapse}
img{border:0;outline:none;text-decoration:none;-ms-interpolation-mode:bicubic}
a{color:${COLORS.primary}}
@media (max-width:620px){
.dx-outer{padding:16px 8px!important}
.dx-card,.dx-foot{width:100%!important}
.dx-pad{padding-left:20px!important;padding-right:20px!important}
.dx-code{font-size:28px!important;letter-spacing:6px!important}
}
@media (prefers-color-scheme:dark){
.dx-bg{background:#0b0f17!important}
.dx-card{background:#111827!important;border-color:#273449!important}
.dx-title,.dx-value{color:#f1f5f9!important}
.dx-text{color:#cbd5e1!important}
.dx-muted{color:#94a3b8!important}
.dx-box{background:#1e293b!important;border-color:#273449!important}
.dx-notice{background:#2a1a10!important}
.dx-rule{border-color:#273449!important}
}
</style>
</head>
<body class="dx-bg" style="margin:0;padding:0;background:${COLORS.page}">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:${COLORS.page}">${e(content.preheader)}${'&#8199;&#847;'.repeat(40)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="dx-bg" style="background:${COLORS.page}">
<tr><td align="center" class="dx-outer" style="padding:32px 16px">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" class="dx-card" dir="${dir}" style="width:600px;max-width:600px;background:${COLORS.card};border:1px solid ${COLORS.border};border-radius:12px;border-collapse:separate;overflow:hidden">
<tr><td style="height:4px;line-height:4px;font-size:0;background:${COLORS.primary};border-radius:12px 12px 0 0">&nbsp;</td></tr>
<tr><td class="dx-pad" align="${align}" style="padding:28px 40px 0">
<img src="cid:${IMAGES.logo.cid}" width="150" height="28" alt="${e(layout.logoAlt!)}" style="display:block;width:150px;height:auto;color:${COLORS.primary};font-family:${FONT};font-size:22px;font-weight:700">
</td></tr>
<tr><td class="dx-pad" dir="${dir}" style="padding:28px 40px 8px;text-align:${align};font-family:${FONT}">
<h1 class="dx-title" style="margin:0 0 20px;font-size:22px;line-height:30px;font-weight:600;color:${COLORS.title};font-family:${FONT}">${e(content.title)}</h1>
${blocks}
<p class="dx-text" style="margin:24px 0 0;font-size:15px;line-height:24px;color:${COLORS.text}">${e(layout.closing!)}<br><strong class="dx-title" style="color:${COLORS.title};font-weight:600">${e(layout.signature!)}</strong></p>
</td></tr>
<tr><td class="dx-pad" style="padding:24px 40px 28px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="dx-rule" style="border-top:1px solid ${COLORS.border}">
<tr><td style="padding-top:24px">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" dir="${dir}" align="${align}">
<tr>
<td valign="middle" style="padding-${rtl ? 'left' : 'right'}:16px">
<img src="cid:${IMAGES.award.cid}" width="80" height="57" alt="${e(layout.awardAlt!)}" style="display:block;width:80px;height:auto">
</td>
<td valign="middle" style="padding-${rtl ? 'right' : 'left'}:16px;border-${rtl ? 'right' : 'left'}:1px solid ${COLORS.border};text-align:${align};font-family:${FONT}" class="dx-rule">
<img src="cid:${IMAGES.logo.cid}" width="120" height="23" alt="${e(layout.logoAlt!)}" style="display:block;width:120px;height:auto;margin:0 0 8px;color:${COLORS.primary};font-size:16px;font-weight:700">
<p class="dx-text" style="margin:0;font-size:13px;line-height:20px;color:${COLORS.text}">${e(layout.footerCompany!)}</p>
<p class="dx-text" style="margin:0;font-size:13px;line-height:20px;color:${COLORS.text}"><a href="tel:${DROPPEX_CONTACT.phoneHref}" style="color:${COLORS.text};text-decoration:none" class="dx-text">${phoneLine(content.locale)}</a></p>
</td>
</tr>
</table>
</td></tr>
</table>
</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" class="dx-foot" style="width:600px;max-width:600px">
<tr><td class="dx-pad dx-muted" dir="${dir}" align="center" style="padding:20px 40px 0;font-family:${FONT};font-size:12px;line-height:18px;color:${COLORS.muted};text-align:center">${e(layout.footerAutomatic!)}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

/** « Tél. : +216 … » avec le numéro isolé de gauche à droite (sinon inversé en arabe). */
function phoneLine(locale: Locale): string {
  const marker = '\u0000PHONE\u0000';
  const label = emailTexts('layout', locale, { phone: marker }).footerPhone!;
  const number = `<span dir="ltr" style="unicode-bidi:isolate">${escapeHtml(DROPPEX_CONTACT.phone)}</span>`;
  return escapeHtml(label).replace(marker, number);
}

function renderBlock(block: EmailBlock, align: string): string {
  const e = escapeHtml;
  switch (block.kind) {
    case 'paragraph':
      return `<p class="dx-text" style="margin:0 0 16px;font-size:15px;line-height:24px;color:${COLORS.text}">${e(block.text)}</p>\n`;
    case 'code':
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px"><tr>
<td align="center" class="dx-box" style="padding:20px 12px;background:${COLORS.fieldBg};border:1px solid ${COLORS.border};border-radius:12px">
<span class="dx-code" dir="ltr" style="font-family:${MONO};font-size:34px;line-height:40px;font-weight:600;letter-spacing:10px;color:${COLORS.primary};mso-line-height-rule:exactly">${e(block.value)}</span>
</td></tr></table>\n`;
    case 'field':
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 12px"><tr>
<td class="dx-box" style="padding:12px 16px;background:${COLORS.fieldBg};border:1px solid ${COLORS.border};border-radius:8px;text-align:${align}">
<p class="dx-muted" style="margin:0 0 4px;font-family:${FONT};font-size:12px;line-height:16px;font-weight:500;color:${COLORS.muted}">${e(block.label)}</p>
<p ${block.accent ? '' : 'class="dx-value" '}dir="ltr" style="margin:0;font-family:${MONO};font-size:17px;line-height:24px;font-weight:600;color:${block.accent ? COLORS.primary : COLORS.title};text-align:${align};word-break:break-all;${block.accent ? 'letter-spacing:1px' : ''}">${e(block.value)}</p>
</td></tr></table>\n`;
    case 'button': {
      const url = e(block.url);
      return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="${align}" style="margin:12px 0 24px"><tr>
<td align="center" style="border-radius:8px;background:${COLORS.primary}">
<!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" href="${url}" style="height:44px;v-text-anchor:middle;width:220px" arcsize="18%" stroke="f" fillcolor="${COLORS.primary}"><center style="color:#ffffff;font-family:Arial,sans-serif;font-size:15px;font-weight:bold">${e(block.label)}</center></v:roundrect><![endif]-->
<!--[if !mso]><!--><a href="${url}" target="_blank" style="display:inline-block;padding:12px 28px;font-family:${FONT};font-size:15px;line-height:20px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px;background:${COLORS.primary};text-align:center">${e(block.label)}</a><!--<![endif]-->
</td></tr></table>
<div style="clear:both;font-size:0;line-height:0">&nbsp;</div>\n`;
    }
    case 'notice':
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 8px"><tr>
<td class="dx-notice" style="padding:12px 16px;background:${COLORS.noticeBg};border-${align}:3px solid ${COLORS.primary};border-radius:8px;text-align:${align}">
<p class="dx-text" style="margin:0;font-family:${FONT};font-size:13px;line-height:20px;color:${COLORS.text}">${e(block.text)}</p>
</td></tr></table>\n`;
  }
}

function renderText(content: EmailContent, layout: Record<string, string>): string {
  const colon = content.locale === 'fr' ? ' : ' : ': ';
  // Un bloc par paragraphe, séparés par une ligne vide ; les champs qui se suivent restent groupés
  const paragraphs: string[] = [content.title];
  content.blocks.forEach((block, index) => {
    const line = textOf(block, colon);
    if (block.kind === 'field' && content.blocks[index - 1]?.kind === 'field') {
      paragraphs[paragraphs.length - 1] += `\n${line}`;
    } else {
      paragraphs.push(line);
    }
  });
  paragraphs.push(
    `${layout.closing!}\n${layout.signature!}`,
    `--\n${layout.footerCompany!}\n${layout.footerPhone!}`,
    layout.footerAutomatic!,
  );
  return paragraphs.join('\n\n');
}

function textOf(block: EmailBlock, colon: string): string {
  switch (block.kind) {
    case 'paragraph':
    case 'notice':
      return block.text;
    case 'code':
      return block.value;
    case 'field':
      return `${block.label}${colon}${block.value}`;
    case 'button':
      return `${block.label}${colon}${block.url}`;
  }
}
