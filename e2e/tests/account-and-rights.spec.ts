// « Mon compte » et écrans d'un compte aux droits limités (DAT §10, décisions n° 45 et 50).
import { ACCOUNTS, E2E_PASSWORD, selfServiceAccount } from '../support/env.ts';
import {
  capture,
  expect,
  expectScreen,
  navigate,
  signIn,
  submitLogin,
  test,
} from '../support/fixtures.ts';

test.describe('Mon compte', () => {
  test('changer de langue, puis de mot de passe (toutes les sessions fermées)', async ({
    page,
  }, testInfo) => {
    const account = selfServiceAccount(testInfo.project.name);
    await signIn(page, account);
    await page.getByRole('button', { name: `Menu de ${account.name}` }).click();
    await page.getByRole('menuitem', { name: 'Mon compte' }).click();
    await expectScreen(page, 'Mon compte');
    await expect(page.getByText(account.identifier)).toBeVisible();
    await capture(page, testInfo, '50-mon-compte');

    // Décision n° 45 : langue enregistrée sur le compte
    await page.getByRole('combobox', { name: 'Langue' }).click();
    await page.getByRole('option', { name: 'English' }).click();
    await expectScreen(page, 'My account');
    await capture(page, testInfo, '51-mon-compte-anglais');
    await page.getByRole('combobox', { name: 'Language' }).click();
    await page.getByRole('option', { name: 'Français' }).click();
    await expectScreen(page, 'Mon compte');

    const newPassword = `${E2E_PASSWORD}-2`;
    await page.getByRole('textbox', { name: 'Mot de passe actuel' }).fill(account.password);
    await page
      .getByRole('textbox', { name: 'Nouveau mot de passe', exact: true })
      .fill(newPassword);
    await page
      .getByRole('textbox', { name: 'Confirmer le nouveau mot de passe' })
      .fill(newPassword);
    await page.getByRole('button', { name: 'Changer le mot de passe' }).click();
    await expectScreen(page, 'Connexion');
    await expect(page.getByText('Mot de passe modifié')).toBeVisible();

    await submitLogin(page, account);
    await expect(page.getByRole('alert')).toContainText('Identifiant ou mot de passe incorrect');
    await signIn(page, { ...account, password: newPassword });
  });
});

test.describe('Droits limités (Chef Dépôt, hub SOUSSE)', () => {
  test('menu sans « Accès », écran des comptes refusé, référentiel en lecture', async ({
    page,
  }, testInfo) => {
    await signIn(page, ACCOUNTS.chefDepot);
    await expect(page.getByRole('link', { name: 'Comptes', exact: true })).toHaveCount(0);

    await page.goto('/admin/users');
    await expect(page.getByRole('heading', { name: 'Accès refusé' })).toBeVisible();
    await capture(page, testInfo, '52-acces-refuse');

    await page.goto('/');
    await navigate(page, 'Agences');
    await expectScreen(page, 'Agences');
    await expect(page.getByRole('button', { name: 'Nouvelle agence' })).toHaveCount(0);

    await navigate(page, 'Circuits');
    await expectScreen(page, 'Circuits');
    // Le sélecteur d'agence de l'en-tête a été retiré : le filtre agence vit sur la page
    await expect(page.getByRole('combobox', { name: 'Agence active' })).toHaveCount(0);
    await capture(page, testInfo, '53-circuits-chef-depot');
  });
});
