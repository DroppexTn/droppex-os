import { Outlet } from 'react-router';
import { useTranslation } from 'react-i18next';
import { PreferencesPill } from '@/shared/components/preferences-pill';
import { AuthPanel } from './auth-panel';
import { Brand } from './brand';

/** Année de la mention de copyright, lue une fois au chargement (pas de date pendant le rendu). */
const COPYRIGHT_YEAR = new Date().getFullYear();

/**
 * Écrans de connexion en deux volets : formulaire à gauche, panneau de marque à droite
 * (≥ 1024 px seulement) ; en en-tête, la pilule langue et thème du menu latéral.
 */
export function AuthLayout() {
  const { t } = useTranslation('auth');
  return (
    <div className="flex min-h-dvh bg-background">
      <div className="flex min-h-dvh flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center justify-between px-4 md:px-8">
          <Brand />
          <PreferencesPill side="bottom" align="end" />
        </header>
        <main
          id="main"
          className="flex flex-1 items-start justify-center px-4 pt-6 pb-16 sm:items-center sm:pt-0"
        >
          <div className="w-full max-w-md">
            <Outlet />
          </div>
        </main>
        <footer className="px-4 pb-6 text-center text-xs text-muted-foreground">
          <small className="text-xs">{t('footer', { year: COPYRIGHT_YEAR })}</small>
        </footer>
      </div>
      <AuthPanel className="hidden lg:block lg:w-1/2" />
    </div>
  );
}
