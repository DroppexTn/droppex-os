// Coquille et navigation à chaque taille d'écran (guide UI/UX §5.1, §5.2).
import { ACCOUNTS } from '../support/env.ts';
import {
  capture,
  expect,
  expectScreen,
  isNarrow,
  navigate,
  signIn,
  test,
} from '../support/fixtures.ts';

const SCREENS = [
  { menu: 'Comptes', title: 'Comptes', url: /\/admin\/users$/, shot: '10-comptes' },
  { menu: 'Rôles et droits', title: 'Rôles et droits', url: /\/admin\/roles$/, shot: '11-roles' },
  {
    menu: 'Gouvernorats et délégations',
    title: 'Gouvernorats et délégations',
    url: /\/geo\/governorates$/,
    shot: '12-gouvernorats',
  },
  { menu: 'Agences', title: 'Agences', url: /\/geo\/branches$/, shot: '13-agences' },
  { menu: 'Circuits', title: 'Circuits', url: /\/circuits/, shot: '14-circuits' },
  { menu: 'Tableau de bord', title: 'Tableau de bord', url: /\/$/, shot: '15-tableau-de-bord' },
];

test('chaque écran s’ouvre par le menu, sans débordement', async ({ page }, testInfo) => {
  await signIn(page, ACCOUNTS.admin);
  if (isNarrow(page)) {
    await expect(page.getByRole('navigation', { name: 'Navigation principale' })).toBeHidden();
  } else {
    await expect(page.getByRole('button', { name: 'Ouvrir le menu' })).toBeHidden();
  }
  for (const screen of SCREENS) {
    await navigate(page, screen.menu);
    await expect(page).toHaveURL(screen.url);
    await expectScreen(page, screen.title);
    await capture(page, testInfo, screen.shot);
  }
});

test('décision n° 6 : logo officiel sur la connexion, dans la coquille et en icône d’onglet', async ({
  page,
}) => {
  await page.goto('/login');
  await expect(page.getByRole('link', { name: 'Droppex Back-office' })).toBeVisible();
  // Icône d’onglet reprise du site officiel droppex.com.
  await expect(page.locator('link[rel="icon"]').first()).toHaveAttribute('href', '/favicon.png');
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute(
    'href',
    '/apple-touch-icon.png',
  );
  for (const icon of ['/favicon.png', '/apple-touch-icon.png']) {
    const response = await page.request.get(icon);
    expect(response.ok()).toBe(true);
    expect(response.headers()['content-type']).toContain('image/png');
  }
  await signIn(page, ACCOUNTS.admin);
  // Barre latérale (≥ 768 px) ou icône seule dans la barre collante (mobile) : un seul logo visible.
  await expect(
    page.getByRole('link', { name: 'Droppex Back-office' }).locator('visible=true'),
  ).toHaveCount(1);
  await page.getByRole('link', { name: 'Droppex Back-office' }).locator('visible=true').click();
  await expectScreen(page, 'Tableau de bord');
});

test('le tiroir de navigation se ferme par Échap (mobile)', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'tiroir seulement sous 768 px');
  await signIn(page, ACCOUNTS.admin);
  await page.getByRole('button', { name: 'Ouvrir le menu' }).click();
  const drawer = page.getByRole('dialog');
  await expect(drawer.getByRole('link', { name: 'Comptes', exact: true })).toBeVisible();
  await capture(page, testInfo, '16-tiroir');
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
});

test('guide UI/UX §5.1 : menu latéral réduit aux icônes puis développé, choix mémorisé (≥ 768 px)', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name === 'mobile', 'sous 768 px, le menu est un tiroir');
  await signIn(page, ACCOUNTS.admin);
  const sidebar = page.locator('#app-sidebar');
  const nav = page.getByRole('navigation', { name: 'Navigation principale' });
  await expect(sidebar).toHaveCSS('width', '256px');

  await page.getByRole('button', { name: 'Réduire le menu' }).click();
  await expect(sidebar).toHaveCSS('width', '72px');
  await expect(page.getByRole('button', { name: 'Développer le menu' })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  // Icônes seules : le libellé reste le nom du lien et s'affiche en infobulle
  const users = nav.getByRole('link', { name: 'Comptes', exact: true });
  await users.hover();
  await expect(page.getByRole('tooltip', { name: 'Comptes' })).toBeVisible();
  await users.click();
  await expectScreen(page, 'Comptes');
  // Entrée stylée et icône visible, élément actif signalé
  await expect(users).toHaveCSS('height', '40px');
  await expect(users.locator('svg')).toBeVisible();
  await expect(users).toHaveAttribute('aria-current', 'page');
  await capture(page, testInfo, '19-menu-reduit');

  // Choix gardé après un rechargement
  await page.reload();
  await expect(page.getByRole('button', { name: 'Développer le menu' })).toBeVisible();
  await expect(sidebar).toHaveCSS('width', '72px');

  // Raccourci clavier Ctrl+B
  await page.keyboard.press('Control+b');
  await expect(sidebar).toHaveCSS('width', '256px');
  await expect(page.getByRole('button', { name: 'Réduire le menu' })).toBeVisible();
  // Bouton icône seule : aucun texte visible, nom accessible et infobulle
  await expect(page.getByRole('button', { name: 'Réduire le menu' })).toHaveText('');
  await capture(page, testInfo, '20-menu-developpe');
  await expectScreen(page, 'Comptes');
});

test('guide UI/UX §5.1 : thème et langue depuis le pied du menu latéral (≥ 768 px)', async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name === 'mobile',
    'sous 768 px, la pilule est en bas du tiroir (test « menu utilisateur » plus bas)',
  );
  // Compte partagé entre les tailles : la langue n'est pas enregistrée sur son profil ici
  // (couvert par « Mon compte » et les tests unitaires).
  await page.route('**/api/v1/me/locale', (route) => route.fulfill({ status: 204 }));
  await signIn(page, ACCOUNTS.admin);
  const sidebar = page.locator('#app-sidebar');

  // Un seul bouton de thème, dont l'icône et le nom suivent le thème affiché
  await sidebar.getByRole('button', { name: 'Passer au thème sombre' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await expect(sidebar.getByRole('button', { name: 'Passer au thème clair' })).toBeVisible();

  await sidebar.getByRole('button', { name: 'Langue : Français' }).click();
  await page.getByRole('menuitemradio', { name: 'English' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(
    page
      .getByRole('navigation', { name: 'Main navigation' })
      .getByRole('link', { name: 'Accounts', exact: true }),
  ).toBeVisible();
  await capture(page, testInfo, '21-pied-menu-sombre-en');

  // Menu réduit : la même pilule, en colonne, et la réduction dessous
  await sidebar.getByRole('button', { name: 'Collapse menu' }).click();
  await expect(sidebar).toHaveCSS('width', '72px');
  await sidebar.getByRole('button', { name: 'Language: English' }).click();
  await page.getByRole('menuitemradio', { name: 'Français' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await sidebar.getByRole('button', { name: 'Passer au thème clair' }).click();
  await expect(page.locator('html')).not.toHaveClass(/dark/);
  await capture(page, testInfo, '22-pied-menu-reduit');
  await expectScreen(page, 'Tableau de bord');
});

test('adresse inconnue : page introuvable avec retour à l’accueil', async ({ page }, testInfo) => {
  await signIn(page, ACCOUNTS.admin);
  await page.goto('/cette-page-n-existe-pas');
  await expect(page.getByRole('heading', { name: 'Page introuvable' })).toBeVisible();
  await capture(page, testInfo, '17-introuvable');
  await page.getByRole('link', { name: 'Retour à l’accueil' }).click();
  await expectScreen(page, 'Tableau de bord');
});

test('tableau de bord : l’accès rapide « Comptes clients » ouvre la liste (décision n° 86)', async ({
  page,
}) => {
  await signIn(page, ACCOUNTS.admin);
  await page.getByRole('main').getByRole('link', { name: 'Comptes clients' }).click();
  await expectScreen(page, 'Comptes clients');
});

test('recherche globale : la palette ouvre l’écran choisi', async ({ page }) => {
  await signIn(page, ACCOUNTS.admin);
  await page.getByRole('button', { name: 'Recherche globale' }).locator('visible=true').click();
  await page.getByPlaceholder('Rechercher un écran…').fill('Comptes');
  await page.getByRole('option', { name: 'Comptes', exact: true }).click();
  await expectScreen(page, 'Comptes');
});

test('cloche de notifications : panneau vide, fermeture par Échap', async ({ page }) => {
  await signIn(page, ACCOUNTS.admin);
  await page.getByRole('button', { name: 'Notifications' }).click();
  await expect(page.getByText('Aucune notification')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Aucune notification')).toBeHidden();
});

test('cloche de notifications : « Voir toutes les notifications » ouvre la page et ferme le panneau', async ({
  page,
}, testInfo) => {
  await signIn(page, ACCOUNTS.admin);
  await page.getByRole('button', { name: 'Notifications' }).click();
  await page.getByRole('link', { name: 'Voir toutes les notifications' }).click();
  await expect(page).toHaveURL(/\/notifications$/);
  await expectScreen(page, 'Notifications');
  await expect(page.getByRole('link', { name: 'Voir toutes les notifications' })).toBeHidden();
  await expect(page.getByRole('status')).toContainText(/Mises à jour en direct/);
  await expect(page.getByText('Aucune notification', { exact: true })).toBeVisible();
  await capture(page, testInfo, '16-notifications');
  await page.getByRole('tab', { name: 'Non lues (0)' }).click();
  await expect(page).toHaveURL(/\/notifications\?tab=unread$/);
  await expect(page.getByText('Aucune notification non lue')).toBeVisible();
});

test('menu utilisateur : compte et déconnexion seulement, thème sombre par la pilule', async ({
  page,
}, testInfo) => {
  await signIn(page, ACCOUNTS.admin);
  await page.getByRole('button', { name: `Menu de ${ACCOUNTS.admin.name}` }).click();
  await expect(page.getByRole('menuitem', { name: 'Mon compte' })).toBeVisible();
  await expect(page.getByRole('menuitemradio')).toHaveCount(0);
  await page.keyboard.press('Escape');

  // Sous 768 px, la pilule langue et thème est en bas du tiroir
  const narrow = isNarrow(page);
  if (narrow) await page.getByRole('button', { name: 'Ouvrir le menu' }).click();
  const container = narrow ? page.getByRole('dialog') : page.locator('#app-sidebar');
  const toDark = container.getByRole('button', { name: 'Passer au thème sombre' });
  if (narrow) await expect(toDark).toHaveCSS('height', '44px');
  await toDark.click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  if (narrow) {
    await container.getByRole('button', { name: 'Fermer' }).click();
    await expect(container).toBeHidden();
  }
  await navigate(page, 'Comptes');
  await expectScreen(page, 'Comptes');
  await capture(page, testInfo, '18-comptes-sombre');
});
