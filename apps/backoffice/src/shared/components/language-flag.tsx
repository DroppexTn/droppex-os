import type { Language } from '@droppex/i18n';
import { cn } from '@droppex/ui/lib/utils';

/* Couleurs officielles des drapeaux (illustrations, hors charte : pas des jetons du thème). */
function FlagFr({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden focusable="false">
      <rect width="40" height="40" fill="#FFFFFF" />
      <rect width="13.4" height="40" fill="#0055A4" />
      <rect x="26.6" width="13.4" height="40" fill="#EF4135" />
    </svg>
  );
}

function FlagEn({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden focusable="false">
      <rect width="40" height="40" fill="#012169" />
      <path d="M0 0 40 40 M40 0 0 40" stroke="#FFFFFF" strokeWidth="8" />
      <path d="M0 0 40 40 M40 0 0 40" stroke="#C8102E" strokeWidth="4" />
      <path d="M20 0 V40 M0 20 H40" stroke="#FFFFFF" strokeWidth="13" />
      <path d="M20 0 V40 M0 20 H40" stroke="#C8102E" strokeWidth="8" />
    </svg>
  );
}

function FlagAr({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden focusable="false">
      <rect width="40" height="40" fill="#E70013" />
      <circle cx="20" cy="20" r="10" fill="#FFFFFF" />
      <circle cx="20" cy="20" r="6.5" fill="#E70013" />
      <circle cx="22.5" cy="20" r="5.2" fill="#FFFFFF" />
    </svg>
  );
}

const FLAGS: Record<Language, typeof FlagFr> = { fr: FlagFr, en: FlagEn, ar: FlagAr };

/** Drapeau de la langue (sélecteurs de langue) ; décoratif, le libellé reste textuel. */
export function Flag({ language, className }: { language: Language; className?: string }) {
  const Drawing = FLAGS[language] ?? FlagFr;
  return (
    <span className={cn('inline-flex size-5 shrink-0 overflow-hidden rounded-sm', className)}>
      <Drawing className="size-full" />
    </span>
  );
}
