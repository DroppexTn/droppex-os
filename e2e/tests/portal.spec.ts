// Portail des clients (DAT §13 ; DS-03 §2) : connexion du propriétaire d'un compte client avec
// ses accès copiés (décisions n° 70 et 98), tableau de bord « bientôt disponible », Mon compte
// (langues fr/en/ar, mot de passe, verrouillage de l'écran, décision n° 101), refus du personnel.
import { createClientAccount } from '../support/api.ts';
import { ACCOUNTS, E2E_PASSWORD } from '../support/env.ts';
import {
  capture,
  expect,
  expectScreen,
  signIn,
  submitLogin,
  test,
  uniqueSuffix,
} from '../support/fixtures.ts';

const PIN = '4827';

test.describe('Portail : connexion', () => {
  test('écran de connexion de l’espace client, mot de passe incorrect refusé et vidé', async ({
    page,
  }, testInfo) => {
    await page.goto('/login');
    await expectScreen(page, 'Connexion');
    await expect(page.getByText('Espace client', { exact: true })).toBeVisible();
    await expect(page.getByText('Votre espace client Droppex')).toBeVisible();
    await expect(page.getByText(/Contactez votre commercial Droppex/)).toBeVisible();
    await capture(page, testInfo, 'p01-connexion');

    await submitLogin(page, {
      identifier: 'inconnu@droppex.test',
      password: 'mauvais-mot-de-passe',
      name: '',
    });
    await expect(page.getByRole('alert')).toContainText('Identifiant ou mot de passe incorrect');
    await expect(page.getByRole('textbox', { name: 'Mot de passe', exact: true })).toHaveValue('');
  });

  test('décisions n° 70 et 98 : le propriétaire se connecte avec ses accès copiés, par e-mail puis par téléphone', async ({
    page,
    request,
  }, testInfo) => {
    const client = await createClientAccount(request, testInfo, {
      businessName: `Boutique ${uniqueSuffix(testInfo)}`,
      ownerName: 'Amira Ben Salah',
    });
    const owner = { identifier: client.email!, password: client.password, name: client.ownerName };

    await signIn(page, owner);
    await expectScreen(page, 'Tableau de bord');
    await expect(
      page.getByText('Bonjour Amira, bienvenue dans votre espace Droppex.'),
    ).toBeVisible();
    await expect(page.getByText('Bientôt disponible')).toBeVisible();
    // Offre et raison sociale du compte à côté du titre (DS-03)
    await expect(page.getByText('Dropship Lite')).toBeVisible();
    await expect(page.getByText(client.businessName)).toBeVisible();
    // Les 10 menus de DS-03 §2, informatifs seulement
    const upcoming = page.getByRole('region', { name: 'Ce qui vous attend' });
    await expect(upcoming.getByRole('listitem')).toHaveCount(10);
    await expect(upcoming.getByText('À venir')).toHaveCount(10);
    await expect(upcoming.getByRole('link')).toHaveCount(0);
    // Menu latéral réduit au tableau de bord
    await expect(page.getByRole('link', { name: 'Comptes clients' })).toHaveCount(0);
    await capture(page, testInfo, 'p02-tableau-de-bord');

    // Palette de recherche (guide UI/UX §5.1) : les écrans de l'en-tête y sont aussi
    await page.getByRole('button', { name: 'Recherche globale' }).locator('visible=true').click();
    await page.getByPlaceholder('Rechercher un écran…').fill('compte');
    await page.getByRole('option', { name: 'Mon compte', exact: true }).click();
    await expectScreen(page, 'Mon compte');
    await page.keyboard.press('Control+k');
    await page.getByRole('option', { name: 'Tableau de bord', exact: true }).click();
    await expectScreen(page, 'Tableau de bord');

    // Jeton d'accès en mémoire : le rechargement reprend la session par le cookie du portail
    await page.reload();
    await expectScreen(page, 'Tableau de bord');

    // Déconnexion par le menu utilisateur, puis connexion par le téléphone 1 (8 chiffres)
    await page.getByRole('button', { name: `Menu de ${owner.name}` }).click();
    await page.getByRole('menuitem', { name: 'Se déconnecter' }).click();
    await expectScreen(page, 'Connexion');
    await expect(page.getByText('Vous êtes déconnecté')).toBeVisible();
    await signIn(page, { ...owner, identifier: client.phone });
  });

  test('miroir de la décision n° 52 : un compte du personnel est refusé par le portail', async ({
    page,
  }, testInfo) => {
    await submitLogin(page, ACCOUNTS.chefDepot);
    await expect(page.getByRole('alert')).toContainText('Espace réservé aux clients Droppex');
    await expect(page).toHaveURL(/\/login/);
    await capture(page, testInfo, 'p03-personnel-refuse');
  });

  test('décision n° 45 : langue et thème depuis la pilule de l’écran de connexion, arabe de droite à gauche', async ({
    page,
  }, testInfo) => {
    await page.goto('/login');
    const header = page.getByRole('banner');
    await header.getByRole('button', { name: 'Passer au thème sombre' }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);

    await header.getByRole('button', { name: 'Langue : Français' }).click();
    await page.getByRole('menuitemradio', { name: 'العربية' }).click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expectScreen(page, 'تسجيل الدخول');
    await capture(page, testInfo, 'p04-connexion-arabe-sombre');
  });
});

test.describe('Portail : Mon compte', () => {
  test('identité sans périmètre, langue arabe puis retour, changement de mot de passe (sessions fermées)', async ({
    page,
    request,
  }, testInfo) => {
    const client = await createClientAccount(request, testInfo, {
      businessName: `Compte ${uniqueSuffix(testInfo)}`,
    });
    const owner = { identifier: client.email!, password: client.password, name: client.ownerName };
    await signIn(page, owner);
    await page.getByRole('button', { name: `Menu de ${owner.name}` }).click();
    await page.getByRole('menuitem', { name: 'Mon compte' }).click();
    await expectScreen(page, 'Mon compte');
    const main = page.getByRole('main');
    await expect(main.getByText(client.email!)).toBeVisible();
    await expect(main.getByText('Marchand Lite')).toBeVisible();
    await expect(main.getByText('Périmètre')).toHaveCount(0);
    await capture(page, testInfo, 'p05-mon-compte');

    // Décision n° 45 : arabe proposé sur le portail, écrit de droite à gauche, enregistré sur le compte
    await page.getByRole('combobox', { name: 'Langue' }).click();
    await page.getByRole('option', { name: 'العربية' }).click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expectScreen(page, 'حسابي');
    await capture(page, testInfo, 'p06-mon-compte-arabe');
    await page.getByRole('combobox', { name: 'اللغة' }).click();
    await page.getByRole('option', { name: 'Français' }).click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await expectScreen(page, 'Mon compte');

    // Décision n° 70 : le mot de passe provisoire se change ici ; toutes les sessions sont fermées
    const newPassword = `${E2E_PASSWORD}-client`;
    await page.getByRole('textbox', { name: 'Mot de passe actuel' }).fill(owner.password);
    await page
      .getByRole('textbox', { name: 'Nouveau mot de passe', exact: true })
      .fill(newPassword);
    await page
      .getByRole('textbox', { name: 'Confirmer le nouveau mot de passe' })
      .fill(newPassword);
    await page.getByRole('button', { name: 'Changer le mot de passe' }).click();
    await expectScreen(page, 'Connexion');
    await expect(page.getByText('Mot de passe modifié')).toBeVisible();

    await submitLogin(page, owner);
    await expect(page.getByRole('alert')).toContainText('Identifiant ou mot de passe incorrect');
    await signIn(page, { ...owner, password: newPassword });
  });

  test('décision n° 101 : activer le verrouillage de l’écran, verrouiller, déverrouiller', async ({
    page,
    request,
  }, testInfo) => {
    const client = await createClientAccount(request, testInfo, {
      businessName: `Verrou ${uniqueSuffix(testInfo)}`,
    });
    const owner = { identifier: client.email!, password: client.password, name: client.ownerName };
    await signIn(page, owner);
    const userMenu = page.getByRole('button', { name: `Menu de ${owner.name}` });
    await userMenu.click();
    await expect(page.getByRole('menuitem', { name: /Verrouiller l’écran/ })).toHaveCount(0);
    await page.getByRole('menuitem', { name: 'Mon compte' }).click();
    await expectScreen(page, 'Mon compte');

    await page.getByRole('switch', { name: 'Verrouillage de l’écran' }).click();
    const dialog = page.getByRole('dialog', { name: 'Choisir un code PIN' });
    await dialog.getByRole('textbox', { name: /^Code PIN/ }).fill(PIN);
    await dialog.getByRole('textbox', { name: /^Confirmer le code PIN/ }).fill(PIN);
    await dialog.getByRole('textbox', { name: /^Mot de passe actuel/ }).fill(owner.password);
    await dialog.getByRole('button', { name: 'Activer le verrouillage' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('switch', { name: 'Verrouillage de l’écran' })).toBeChecked();
    await expect(
      page.getByText('Sans aucune activité dans vos onglets de l’espace client.'),
    ).toBeVisible();

    await userMenu.click();
    await page.getByRole('menuitem', { name: /Verrouiller l’écran/ }).click();
    const lock = page.getByRole('dialog', { name: 'Écran verrouillé' });
    await expect(lock).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Mon compte' })).toBeHidden();
    await capture(page, testInfo, 'p07-ecran-verrouille');

    await page.getByRole('textbox', { name: 'Code PIN à 4 chiffres' }).fill('1111');
    await expect(lock.getByText('Code PIN incorrect. Encore 4 essais.')).toBeVisible();
    await page.getByRole('textbox', { name: 'Code PIN à 4 chiffres' }).fill(PIN);
    await expect(lock).toBeHidden();
    await expectScreen(page, 'Mon compte');
  });
});
