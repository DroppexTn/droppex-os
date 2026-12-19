// Colis du portail, lot 1 (DS-03 §4 et §5, DS-04 §4 ; décisions n° 110 à 114) : créer un colis
// (frais TTC en direct, assurance confirmée, décisions n° 99 et 112), le retrouver dans la liste,
// le modifier puis le supprimer (EXCR seulement, décision n° 67), aux trois tailles d'écran.
import type { Page, TestInfo } from '@playwright/test';
import { createClientAccount, phonePrefix } from '../support/api.ts';
import {
  capture,
  expect,
  expectScreen,
  expectToast,
  navigate,
  signIn,
  test,
  toast,
  uniqueSuffix,
} from '../support/fixtures.ts';

/** Action du menu « Actions » de la fiche : menu déroulant dès 640 px, feuille en bas sur téléphone */
function actionItem(page: Page, testInfo: TestInfo, name: string | RegExp) {
  return testInfo.project.name === 'portal-mobile'
    ? page.getByRole('dialog', { name: 'Actions' }).getByRole('button', { name })
    : page.getByRole('menuitem', { name });
}

/** Ouvre la fiche d'un colis : lien du tableau dès 1024 px, bouton de la carte en dessous */
function openParcel(page: Page, ref: string) {
  const name = new RegExp(`Ouvrir le colis ${ref}`);
  return page
    .getByRole('link', { name })
    .or(page.getByRole('button', { name }))
    .or(page.getByRole('row', { name }).and(page.locator('tr[aria-label]')))
    .filter({ visible: true })
    .first();
}

test.describe('Portail : créer et gérer ses colis (DS-03 §4 et §5)', () => {
  test('créer un colis assuré, le retrouver, le modifier puis le supprimer', async ({
    page,
    request,
  }, testInfo) => {
    const client = await createClientAccount(request, testInfo, {
      businessName: `Colis ${uniqueSuffix(testInfo)}`,
      ownerName: 'Amira Ben Salah',
    });
    await signIn(page, {
      identifier: client.email!,
      password: client.password,
      name: client.ownerName,
    });

    // Créer colis (DS-03 §4.2) : frais TTC du compte recalculés en direct (8 000 + 3 000 en Moyen)
    await navigate(page, 'Créer colis');
    await expectScreen(page, 'Créer colis');
    const phone = `${phonePrefix(testInfo)}8${String(Date.now()).slice(-6)}`;
    await page.getByRole('textbox', { name: 'Mobile 1' }).fill(phone);
    await page.getByRole('textbox', { name: 'Nom du destinataire' }).fill('Ahmed Ben Ali');
    await page.getByRole('combobox', { name: 'Gouvernorat' }).click();
    await page.getByRole('option', { name: 'Sousse', exact: true }).click();
    await page.getByRole('combobox', { name: 'Délégation' }).click();
    await page.getByRole('option').first().click();
    await page.getByRole('textbox', { name: /Adresse/ }).fill('12 rue de la plage');
    await page.getByRole('textbox', { name: /Contre-remboursement/ }).fill('120');
    const fee = page.getByRole('textbox', { name: /Frais de livraison/ });
    await expect(fee).toHaveValue(/8,000/);
    await page.getByRole('radio', { name: /Moyen/ }).click();
    await expect(fee).toHaveValue(/11,000/);
    // Récupération pas encore offerte (AV-18)
    await expect(page.getByRole('radio', { name: /Récupération/ })).toBeDisabled();
    await page.getByRole('combobox', { name: 'Type de marchandise' }).click();
    await page.getByRole('option', { name: 'Cosmétique' }).click();
    // DS-03 §4.2 : l'assurance Premium se confirme dans une fenêtre (+10 DT TTC)
    await page.getByRole('checkbox', { name: /Assurance Premium/ }).click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toContainText('10,000');
    await capture(page, testInfo, 'p20-creer-colis');
    await dialog.getByRole('button', { name: 'Confirmer' }).click();
    await expect(page.getByRole('checkbox', { name: /Assurance Premium/ })).toBeChecked();

    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    const created = toast(page, /Colis S\d{10} créé/);
    await expect(created).toBeVisible();
    const ref = (await created.innerText()).match(/S\d{10}/)![0];
    await created.getByRole('button', { name: 'Fermer la notification' }).click();

    // Fiche (DS-03 §5.2) : destinataire, montants, frise CREATED
    await expectScreen(page, ref);
    await expect(page.getByText('Ahmed Ben Ali').first()).toBeVisible();
    await expect(page.getByText('Colis créé')).toBeVisible();
    await capture(page, testInfo, 'p21-fiche-colis');

    // Liste (DS-03 §5.1) : le brouillon est dans l'onglet « Colis créés »
    await navigate(page, 'Gestion des colis');
    await expectScreen(page, 'Gestion des colis');
    await expect(openParcel(page, ref)).toBeVisible();
    await capture(page, testInfo, 'p22-gestion-colis');

    // Recherche par téléphone (DS-03 §5)
    await page.getByRole('searchbox', { name: 'Rechercher un colis' }).fill(phone);
    await expect(openParcel(page, ref)).toBeVisible();

    // Recherche sans résultat : « Aucun colis trouvé », jamais « créez votre premier colis »
    await page.getByRole('searchbox', { name: 'Rechercher un colis' }).fill('00000000');
    await expect(page.getByText('Aucun colis trouvé')).toBeVisible();
    await expect(page.getByText('Aucun colis créé')).toBeHidden();
    await page.getByRole('button', { name: 'Effacer les filtres' }).click();
    await expect(openParcel(page, ref)).toBeVisible();

    // Modifier (EXCR seulement) : COD changé, frais recalculés
    await openParcel(page, ref).click();
    await expectScreen(page, ref);
    await page.getByRole('button', { name: `Actions du colis ${ref}` }).click();
    await actionItem(page, testInfo, `Modifier le colis ${ref}`).click();
    await expectScreen(page, `Modifier le colis ${ref}`);
    await page.getByRole('textbox', { name: /Contre-remboursement/ }).fill('99,500');
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await expectToast(page, `Colis ${ref} modifié`);
    await expectScreen(page, ref);
    await expect(page.getByText('99,500 DT')).toBeVisible();

    // Supprimer (décision n° 67) : confirmation nommée, retour à la liste vide
    await page.getByRole('button', { name: `Actions du colis ${ref}` }).click();
    await actionItem(page, testInfo, `Supprimer le colis ${ref}`).click();
    const confirm = page.getByRole('alertdialog');
    await expect(confirm).toContainText(`Supprimer le colis ${ref}`);
    await capture(page, testInfo, 'p23-supprimer-colis');
    await confirm.getByRole('button', { name: 'Supprimer le colis', exact: true }).click();
    await expectToast(page, `Colis ${ref} supprimé`);
    await expectScreen(page, 'Gestion des colis');
    await expect(page.getByText('Aucun colis créé')).toBeVisible();
  });
});
