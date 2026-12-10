// Connexion au back-office (DAT §10 ; décisions n° 48, 52).
import { ACCOUNTS, mfaAccount } from '../support/env.ts';
import {
  capture,
  expect,
  expectScreen,
  lastMfaCode,
  signIn,
  submitLogin,
  test,
} from '../support/fixtures.ts';

test.describe('Connexion', () => {
  test('écran de connexion lisible, mot de passe incorrect refusé et vidé', async ({
    page,
  }, testInfo) => {
    await page.goto('/login');
    await expectScreen(page, 'Connexion');
    await capture(page, testInfo, '01-connexion');

    await submitLogin(page, { ...ACCOUNTS.admin, password: 'mauvais-mot-de-passe' });
    await expect(page.getByRole('alert')).toContainText('Identifiant ou mot de passe incorrect');
    await expect(page.getByRole('textbox', { name: 'Mot de passe', exact: true })).toHaveValue('');
    await capture(page, testInfo, '02-connexion-erreur');
  });

  test('décision n° 48 : code reçu par e-mail, puis accueil ; la session survit au rechargement', async ({
    page,
  }, testInfo) => {
    const account = mfaAccount(testInfo.project.name);
    const since = Date.now();
    await submitLogin(page, account);
    await expectScreen(page, 'Code de vérification');
    await expect(page.getByText(/Saisir le code envoyé à e\*\*\*/)).toBeVisible();
    await capture(page, testInfo, '03-code-verification');

    const code = await lastMfaCode(account.identifier, since);
    await page.getByLabel('Code reçu').pressSequentially(code);
    await expectScreen(page, 'Tableau de bord');
    await capture(page, testInfo, '04-accueil');

    // Jeton d'accès en mémoire : le rechargement reprend la session par le cookie
    await page.reload();
    await expectScreen(page, 'Tableau de bord');
  });

  test('une page protégée renvoie à la connexion puis revient à la page demandée', async ({
    page,
  }) => {
    await page.goto('/geo/branches');
    await expect(page).toHaveURL(/\/login\?redirect=/);
    await page
      .getByRole('textbox', { name: 'E-mail ou téléphone' })
      .fill(ACCOUNTS.admin.identifier);
    await page
      .getByRole('textbox', { name: 'Mot de passe', exact: true })
      .fill(ACCOUNTS.admin.password);
    await page.getByRole('button', { name: 'Se connecter' }).click();
    await expectScreen(page, 'Agences');
    await expect(page).toHaveURL(/\/geo\/branches$/);
  });

  test('décision n° 52 : un compte livreur est refusé par le serveur', async ({
    page,
  }, testInfo) => {
    await submitLogin(page, ACCOUNTS.driver);
    await expect(page.getByRole('alert')).toContainText('Espace réservé au personnel Droppex');
    await expect(page).toHaveURL(/\/login/);
    await capture(page, testInfo, '05-livreur-refuse');
  });

  test('déconnexion par le menu utilisateur', async ({ page }) => {
    await signIn(page, ACCOUNTS.admin);
    await page.getByRole('button', { name: `Menu de ${ACCOUNTS.admin.name}` }).click();
    await page.getByRole('menuitem', { name: 'Se déconnecter' }).click();
    await expectScreen(page, 'Connexion');
    await expect(page.getByText('Vous êtes déconnecté')).toBeVisible();
    // Le cookie de session est révoqué : un rechargement reste sur la connexion
    await page.reload();
    await expectScreen(page, 'Connexion');
  });

  test('décision n° 45 : langue et thème depuis la pilule de l’écran de connexion', async ({
    page,
  }, testInfo) => {
    await page.goto('/login');
    const header = page.getByRole('banner');

    await header.getByRole('button', { name: 'Passer au thème sombre' }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await expect(header.getByRole('button', { name: 'Passer au thème clair' })).toBeVisible();

    await header.getByRole('button', { name: 'Langue : Français' }).click();
    await page.getByRole('menuitemradio', { name: 'English' }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
    await expect(header.getByRole('button', { name: 'Language: English' })).toBeVisible();
    await expectScreen(page, 'Sign in');
    await capture(page, testInfo, '03-connexion-sombre-en');
  });
});
