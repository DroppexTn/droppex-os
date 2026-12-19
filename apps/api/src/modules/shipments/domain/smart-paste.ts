/**
 * Collage Intelligent (Smart Paste, DS-03 §4.1) : analyse du bloc de texte collé depuis Messenger,
 * Instagram ou WhatsApp et proposition des champs du formulaire. Pur et sans effet : il ne crée
 * jamais rien, le marchand vérifie et enregistre lui-même.
 */

export interface ReferentialNames {
  governorates: readonly { id: string; name: string }[];
  delegations: readonly { id: string; name: string; governorateId: string }[];
}

export interface SmartPasteResult {
  phone1: string | null;
  phone2: string | null;
  recipientName: string | null;
  governorateId: string | null;
  delegationId: string | null;
  addressNote: string | null;
}

/** Comparaison sans accents ni casse (les messages des clients n'ont ni l'un ni l'autre) */
const fold = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Position d'un nom dans le texte replié, en mot entier ; -1 s'il n'y est pas */
function findName(folded: string, name: string): { index: number; length: number } | null {
  const needle = fold(name);
  const pattern = new RegExp(
    `(?<![\\p{L}\\d])${needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`,
    'u',
  );
  const match = pattern.exec(folded);
  return match ? { index: match.index, length: needle.length } : null;
}

export function parseClientMessage(text: string, referential: ReferentialNames): SmartPasteResult {
  // Téléphones : +216 retiré, chiffres recollés (22 334 455 → 22334455), 8 chiffres en 2/4/5/7/9
  const dephoned = text.replace(/\+?216[ .-]?/g, '');
  const joined = dephoned.replace(/(?<=\d)[ .-](?=\d)/g, '');
  const phones = [...joined.matchAll(/(?<!\d)[24579]\d{7}(?!\d)/g)].map((m) => m[0]);
  const [phone1 = null, phone2 = null] = phones;

  const folded = fold(text);

  // Délégation : la plus longue dont le nom apparaît ; son gouvernorat fait foi
  let delegation: { id: string; governorateId: string; index: number; length: number } | null =
    null;
  for (const row of referential.delegations) {
    const hit = findName(folded, row.name);
    if (hit && (!delegation || hit.length > delegation.length)) {
      delegation = { id: row.id, governorateId: row.governorateId, ...hit };
    }
  }

  // Gouvernorat : nom trouvé dans le texte, sinon celui de la délégation
  let governorate: { id: string; index: number; length: number } | null = null;
  for (const row of referential.governorates) {
    const hit = findName(folded, row.name);
    if (hit && (!governorate || hit.length > governorate.length)) {
      governorate = { id: row.id, ...hit };
    }
  }
  if (delegation && governorate && governorate.id !== delegation.governorateId) {
    // Les deux noms se contredisent : la délégation, plus précise, l'emporte
    governorate = null;
  }
  const governorateId = governorate?.id ?? delegation?.governorateId ?? null;

  // Nom du destinataire : les mots en lettres avant le premier numéro (DS-03 §4.1)
  let recipientName: string | null = null;
  const firstPhoneAt = phone1 ? beforeFirstPhone(text) : null;
  if (firstPhoneAt) {
    const words = firstPhoneAt.match(/[\p{L}'’-]+/gu) ?? [];
    recipientName = words.length > 0 ? words.slice(0, 6).join(' ') : null;
  }

  // Note d'adresse : ce qui suit la dernière entité reconnue (délégation ou gouvernorat)
  let addressNote: string | null = null;
  const lastEntity = [delegation, governorate]
    .filter((e): e is NonNullable<typeof e> => e !== null)
    .sort((a, b) => b.index + b.length - (a.index + a.length))[0];
  if (lastEntity) {
    const rest = text
      .slice(lastEntity.index + lastEntity.length)
      .replace(/^[\s,;:./-]+/, '')
      .trim();
    addressNote = rest.length > 0 ? rest : null;
  }

  return {
    phone1,
    phone2,
    recipientName,
    governorateId,
    delegationId: delegation?.id ?? null,
    addressNote,
  };
}

/** Texte avant la première suite de chiffres (téléphone, avec ou sans +216) */
function beforeFirstPhone(text: string): string | null {
  const match = /[+\d]/.exec(text);
  const head = match ? text.slice(0, match.index) : null;
  return head && head.trim().length > 0 ? head : null;
}
