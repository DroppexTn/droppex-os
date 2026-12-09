import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePreferences } from '@/shared/stores/preferences';
import { makeMe } from '@/test/fixtures';
import { renderPage } from '@/test/render';
import { SidebarNav } from './sidebar-nav';
import { SidebarToggle } from './sidebar-toggle';

const ME = makeMe({ permissions: { access: 'READ' } });

/** Barre latérale telle que la monte la coquille (≥ 768 px) */
function Sidebar() {
  const collapsed = usePreferences((state) => state.sidebarCollapsed);
  return (
    <aside id="app-sidebar">
      <SidebarNav collapsed={collapsed} />
      <SidebarToggle controls="app-sidebar" />
    </aside>
  );
}

function mockViewport(fixedSidebar: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query) => ({ matches: fixedSidebar, media: query }) as MediaQueryList,
  );
}

describe('Guide UI/UX §5.1 : menu latéral réductible', () => {
  beforeEach(() => usePreferences.setState({ sidebarCollapsed: false }));
  afterEach(() => vi.restoreAllMocks());

  it('réduit le menu aux icônes puis le développe, en gardant les liens nommés', async () => {
    const user = userEvent.setup();
    renderPage(<Sidebar />, { me: ME });

    const collapse = screen.getByRole('button', { name: 'Réduire le menu' });
    expect(collapse).toHaveAttribute('aria-expanded', 'true');
    expect(collapse).toHaveAttribute('aria-controls', 'app-sidebar');
    expect(screen.getByText('Accès')).toBeVisible();

    await user.click(collapse);
    expect(usePreferences.getState().sidebarCollapsed).toBe(true);
    const expand = screen.getByRole('button', { name: 'Développer le menu' });
    expect(expand).toHaveAttribute('aria-expanded', 'false');
    // Libellé gardé comme nom accessible du lien, montré en infobulle au focus clavier
    const link = screen.getByRole('link', { name: 'Comptes' });
    act(() => link.focus());
    expect(await screen.findByRole('tooltip', { name: 'Comptes' })).toBeInTheDocument();

    await user.click(expand);
    expect(usePreferences.getState().sidebarCollapsed).toBe(false);
    expect(screen.getByRole('button', { name: 'Réduire le menu' })).toBeInTheDocument();
  });

  it('raccourci Ctrl+B dès 768 px, ignoré dans un champ de saisie et sur mobile', async () => {
    mockViewport(true);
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
});
