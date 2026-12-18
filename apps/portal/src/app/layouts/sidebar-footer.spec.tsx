import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { changeLanguage, i18n } from '@/shared/i18n';
import { usePreferences } from '@/shared/stores/preferences';
import { makeMe } from '@/test/fixtures';
import { renderPage } from '@/test/render';
import { api, server } from '@/test/server';
import { SidebarFooter } from './sidebar-footer';
import { SidebarNav } from './sidebar-nav';

const ME = makeMe();

/** Barre latérale telle que la monte la coquille (≥ 768 px) */
function Sidebar() {
  const collapsed = usePreferences((state) => state.sidebarCollapsed);
  return (
    <aside id="app-sidebar">
      <SidebarNav collapsed={collapsed} />
      <SidebarFooter controls="app-sidebar" />
    </aside>
  );
}

/** Largeur simulée : `fixedSidebar` vrai dès 768 px ; le thème du système reste clair. */
function mockViewport(fixedSidebar: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query) =>
      ({
        matches: query.includes('min-width') ? fixedSidebar : false,
        media: query,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }) as unknown as MediaQueryList,
  );
}

describe('Guide UI/UX §5.1 : réduction et préférences du menu latéral', () => {
  beforeEach(() => {
    usePreferences.setState({ sidebarCollapsed: false, theme: 'light' });
    mockViewport(true);
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await changeLanguage('fr');
  });

  it('réduit le menu aux icônes puis le développe, en gardant les liens nommés', async () => {
    const user = userEvent.setup();
    renderPage(<Sidebar />, { me: ME });

    const collapse = screen.getByRole('button', { name: 'Réduire le menu' });
    expect(collapse).toHaveAttribute('aria-expanded', 'true');
    expect(collapse).toHaveAttribute('aria-controls', 'app-sidebar');
    expect(collapse).toHaveTextContent('');
    expect(screen.getByRole('link', { name: 'Tableau de bord' })).toBeVisible();

    await user.click(collapse);
    expect(usePreferences.getState().sidebarCollapsed).toBe(true);
    const expand = screen.getByRole('button', { name: 'Développer le menu' });
    expect(expand).toHaveAttribute('aria-expanded', 'false');
    // Libellé gardé comme nom accessible du lien, montré en infobulle au focus clavier
    const link = screen.getByRole('link', { name: 'Tableau de bord' });
    act(() => link.focus());
    expect(await screen.findByRole('tooltip', { name: 'Tableau de bord' })).toBeInTheDocument();

    await user.click(expand);
    expect(usePreferences.getState().sidebarCollapsed).toBe(false);
    expect(screen.getByRole('button', { name: 'Réduire le menu' })).toBeInTheDocument();
  });

  it('raccourci Ctrl+B dès 768 px, ignoré dans un champ de saisie et sur mobile', async () => {
    const user = userEvent.setup();
    renderPage(
      <>
        <Sidebar />
        <input aria-label="Saisie" />
      </>,
      { me: ME },
    );

    await user.keyboard('{Control>}b{/Control}');
    expect(usePreferences.getState().sidebarCollapsed).toBe(true);

    await user.click(screen.getByRole('textbox', { name: 'Saisie' }));
    await user.keyboard('{Control>}b{/Control}');
    expect(usePreferences.getState().sidebarCollapsed).toBe(true);

    mockViewport(false);
    act(() => (document.activeElement as HTMLElement).blur());
    await user.keyboard('{Control>}b{/Control}');
    expect(usePreferences.getState().sidebarCollapsed).toBe(true);
  });

  it('guide §3.7 : un seul bouton de thème, à icône dynamique, menu développé ou réduit', async () => {
    const user = userEvent.setup();
    renderPage(<Sidebar />, { me: ME });

    await user.click(screen.getByRole('button', { name: 'Passer au thème sombre' }));
    expect(usePreferences.getState().theme).toBe('dark');
    expect(
      screen.queryByRole('button', { name: 'Passer au thème sombre' }),
    ).not.toBeInTheDocument();

    // « Selon l'appareil » : le bouton propose l'inverse du thème affiché (système clair ici)
    act(() => usePreferences.setState({ theme: 'system' }));
    expect(screen.getByRole('button', { name: 'Passer au thème sombre' })).toBeInTheDocument();

    // Menu réduit : même bouton, à côté de la réduction
    await user.click(screen.getByRole('button', { name: 'Réduire le menu' }));
    await user.click(screen.getByRole('button', { name: 'Passer au thème sombre' }));
    await user.click(screen.getByRole('button', { name: 'Passer au thème clair' }));
    expect(usePreferences.getState().theme).toBe('light');
  });

  it('décision n° 45 : changement de langue, enregistré sur le profil', async () => {
    let sent: unknown;
    server.use(
      http.patch(api('/me/locale'), async ({ request }) => {
        sent = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    renderPage(<Sidebar />, { me: ME });

    await user.click(screen.getByRole('button', { name: 'Langue : Français' }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'English' }));

    await waitFor(() => expect(i18n.language).toBe('en'));
    await waitFor(() => expect(sent).toEqual({ locale: 'en' }));
    expect(screen.getByRole('button', { name: 'Language: English' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Collapse menu' })).toBeInTheDocument();
  });
});
