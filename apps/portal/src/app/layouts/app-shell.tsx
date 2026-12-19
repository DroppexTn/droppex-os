import { Button } from '@droppex/ui/components/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@droppex/ui/components/sheet';
import { cn } from '@droppex/ui/lib/utils';
import { MenuIcon } from 'lucide-react';
import { Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router';
import { PreferencesPill } from '@/shared/components/preferences-pill';
import { DetailSkeleton } from '@/shared/components/states';
import { usePreferences } from '@/shared/stores/preferences';
import { Brand } from './brand';
import { ScreenLockHost } from '@/shared/screen-lock/screen-lock-host';
import { CreateParcelButtons } from './create-parcel-buttons';
import { GlobalSearch } from './global-search';
import { LockButton } from './lock-button';
import { Notifications } from './notifications';
import { SidebarNav } from './sidebar-nav';
import { SidebarFooter } from './sidebar-footer';
import { UserMenu } from './user-menu';

/**
 * Coquille du back-office (guide UI/UX §5.1) : menu latéral de 256 px (tiroir sous 768 px),
 * réductible à 72 px (icônes seules, choix mémorisé sur le poste),
 * en-tête collant de 64 px avec recherche globale, cloche de notifications et menu utilisateur.
 */
export function AppShell() {
  const { t } = useTranslation('nav');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const collapsed = usePreferences((state) => state.sidebarCollapsed);

  return (
    <div className="min-h-dvh bg-background">
      <a
        href="#main"
        className="sr-only z-60 rounded-xl bg-card px-4 py-2 font-semibold focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:ring-2 focus:ring-ring"
      >
        {t('skipToContent')}
      </a>

      <aside
        id="app-sidebar"
        data-collapsed={collapsed}
        className={cn(
          'fixed inset-y-0 start-0 z-30 hidden flex-col overflow-hidden border-e bg-card transition-[width] duration-200 ease-out motion-reduce:transition-none md:flex',
          collapsed ? 'w-18' : 'w-64',
        )}
      >
        <div
          className={cn(
            'flex h-16 shrink-0 items-center border-b',
            collapsed ? 'justify-center px-0' : 'px-5',
          )}
        >
          <Brand compact={collapsed} />
        </div>
        <SidebarNav collapsed={collapsed} />
        <SidebarFooter controls="app-sidebar" />
      </aside>

      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent
          side="start"
          className="w-72 gap-0 p-0"
          closeLabel={t('common:close')}
          // Focus sur l'entrée active (sinon la pilule du bas, dont l'infobulle capterait Échap)
          onOpenAutoFocus={(event) => {
            const current = (event.currentTarget as HTMLElement | null)?.querySelector<HTMLElement>(
              '[aria-current="page"]',
            );
            if (current) {
              event.preventDefault();
              current.focus();
            }
          }}
        >
          <SheetHeader className="h-16 justify-center border-b px-5 py-0">
            <SheetTitle asChild>
              <div>
                <Brand />
              </div>
            </SheetTitle>
            <SheetDescription className="sr-only">{t('main')}</SheetDescription>
          </SheetHeader>
          <SidebarNav onNavigate={() => setDrawerOpen(false)} />
          {/* Sous 768 px, langue et thème ne vivent qu'ici (le menu utilisateur ne les porte plus) */}
          <div className="shrink-0 border-t p-3">
            <PreferencesPill side="top" align="start" />
          </div>
        </SheetContent>
      </Sheet>

      <div
        className={cn(
          'transition-[padding] duration-200 ease-out motion-reduce:transition-none',
          collapsed ? 'md:ps-18' : 'md:ps-64',
        )}
      >
        <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b bg-card/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-card/80 md:px-6">
          <Button
            variant="ghost"
            size="icon"
            className="size-11 md:hidden"
            aria-label={t('openMenu')}
            aria-expanded={drawerOpen}
            onClick={() => setDrawerOpen(true)}
          >
            <MenuIcon aria-hidden />
          </Button>
          <Brand compact className="md:hidden" />
          <GlobalSearch />
          <div className="flex-1" />
          {/* DS-03 §3.1 : création d'un colis depuis toutes les pages, avec Édition */}
          <CreateParcelButtons />
          <Notifications />
          <LockButton />
          <UserMenu />
        </header>
        <main id="main" tabIndex={-1} className="mx-auto max-w-7xl p-4 outline-none md:p-6 lg:p-8">
          <Suspense fallback={<DetailSkeleton />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
      {/* Décision n° 101 : écran de verrouillage par-dessus la page, qui reste montée */}
      <ScreenLockHost />
    </div>
  );
}
