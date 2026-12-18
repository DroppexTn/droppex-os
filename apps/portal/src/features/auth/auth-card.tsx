import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/** En-tête commun des écrans de connexion : badge de l'espace, titre et description. */
export function AuthCard({
  title,
  description,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation('auth');
  return (
    <section className="space-y-6">
      <div className="space-y-3">
        <span className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700 dark:border-brand-500/25 dark:bg-brand-500/10 dark:text-brand-300">
          <span className="size-1.5 rounded-full bg-brand-500" aria-hidden />
          {t('portal:auth.badge')}
        </span>
        <div className="space-y-1.5">
          <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}
