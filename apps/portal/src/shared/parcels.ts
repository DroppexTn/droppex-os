import type { ParcelGoodsType, ParcelService } from '@droppex/api-client';

/** Libellé traduit d'un service (DS-03 §4.2.2) */
export function serviceLabel(t: (key: string) => string, service: ParcelService): string {
  return t(`parcels.services.${service}`);
}

/** Libellé d'un type de marchandise dans la langue de l'écran (fr fait foi, décision n° 111) */
export function goodsTypeName(type: ParcelGoodsType | undefined, language: string): string {
  if (!type) return '';
  if (language.startsWith('ar')) return type.nameAr;
  if (language.startsWith('en')) return type.nameEn;
  return type.nameFr;
}
