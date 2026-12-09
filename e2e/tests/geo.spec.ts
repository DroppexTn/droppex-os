// Référentiel géographique et circuits (module geo) à chaque taille d'écran.
import { ACCOUNTS } from '../support/env.ts';
import {
  capture,
  expect,
  expectNoClippedTable,
  expectScreen,
  navigate,
  rowLink,
  signIn,
  test,
  expectToast,
  uniqueSuffix,
  visibleText,
} from '../support/fixtures.ts';

/** Gouvernorat modifié par chaque taille d'écran (les trois tournent en parallèle) */
const GOVERNORATE = { desktop: 'Kairouan', tablet: 'Gabès', mobile: 'Gafsa' } as const;

test('gouvernorats : recherche de zone puis zone mise en avant', async ({ page }, testInfo) => {
  await signIn(page, ACCOUNTS.admin);
  await navigate(page, 'Gouvernorats et zones');
  await expectScreen(page, 'Gouvernorats et zones');
  await expect(page.getByRole('link', { name: /Sidi Bouzid/ }).first()).toBeVisible();

  await page.getByRole('searchbox', { name: 'Rechercher une zone de livraison' }).fill('Regueb');
  await expect(page).toHaveURL(/q=Regueb/);
  await expect(rowLink(page, 'Regueb')).toBeVisible();
  await expectNoClippedTable(page);
  await capture(page, testInfo, '40-zones-recherche');

  await rowLink(page, 'Regueb').click();
  await expectScreen(page, 'Sidi Bouzid');
  await expect(page).toHaveURL(/\/geo\/governorates\/SIDI_BOUZID\?zone=/);
  await expectNoClippedTable(page);
  await capture(page, testInfo, '41-gouvernorat');
});

test('zone : changer son agence', async ({ page }, testInfo) => {
  const governorate = GOVERNORATE[testInfo.project.name as keyof typeof GOVERNORATE];
  await signIn(page, ACCOUNTS.admin);
  await navigate(page, 'Gouvernorats et zones');
  await rowLink(page, governorate).click();
  await expectScreen(page, governorate);

  const edit = page.getByRole('button', { name: /^Modifier la zone / }).first();
  const zoneName = (await edit.getAttribute('aria-label'))!.replace('Modifier la zone ', '');
  await edit.click();
  const dialog = page.getByRole('dialog', { name: `Zone ${zoneName}` });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('combobox', { name: 'Agence' }).click();
  await page.getByRole('option', { name: 'Agence Sfax' }).click();
  await capture(page, testInfo, '42-zone-fenetre');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expectToast(page, `Zone ${zoneName} enregistrée`);
  await expect(dialog).toBeHidden();
});

test('agences : créer, ouvrir et modifier une agence', async ({ page }, testInfo) => {
  const suffix = uniqueSuffix(testInfo);
  const code = `E2E_${suffix}`;
  const name = `Agence ${suffix}`;
  await signIn(page, ACCOUNTS.admin);
  await navigate(page, 'Agences');
  await expectScreen(page, 'Agences');
  await expect(rowLink(page, 'Agence Sousse (Hub Central)')).toBeVisible();
  await expectNoClippedTable(page);

  await page.getByRole('button', { name: 'Nouvelle agence' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Code' }).fill(code);
  await dialog.getByRole('textbox', { name: 'Nom' }).fill(name);
  await dialog.getByRole('radio', { name: 'Agence' }).check();
  await dialog.getByRole('textbox', { name: 'Adresse' }).fill('Route de Tunis, km 3');
  await capture(page, testInfo, '43-agence-creation');
  await dialog.getByRole('button', { name: 'Créer l’agence' }).click();
  await expectToast(page, `Agence ${name} créée`);
  // La création ouvre la fiche de l'agence
  await expectScreen(page, name);
  await page.getByRole('button', { name: `Modifier l’agence ${name}` }).click();
  const edit = page.getByRole('dialog');
  // Le code n'est plus modifiable après la création
  await expect(edit.getByRole('textbox', { name: 'Code' })).not.toBeEditable();
  await edit.getByRole('textbox', { name: 'Nom' }).fill(`${name} B`);
  await edit.getByRole('button', { name: 'Enregistrer' }).click();
  await expectToast(page, `Agence ${name} B enregistrée`);
  await expectScreen(page, `${name} B`);
  await capture(page, testInfo, '44-agence-fiche');
});

test('circuits : créer, modifier les jours, archiver puis retrouver', async ({
  page,
}, testInfo) => {
  const suffix = uniqueSuffix(testInfo);
  const code = `E2E-${suffix}`;
  await signIn(page, ACCOUNTS.admin);
  await navigate(page, 'Circuits');
  await expectScreen(page, 'Circuits');

  await page.getByRole('button', { name: 'Nouveau circuit' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('combobox', { name: 'Agence' }).click();
  await page.getByRole('option', { name: 'Agence Tunis' }).click();
  await dialog.getByRole('textbox', { name: 'Code' }).fill(code);
  await dialog.getByRole('textbox', { name: 'Nom' }).fill(`Circuit ${suffix}`);
  await dialog.getByRole('radio', { name: 'Zone B' }).check();
  await dialog.getByRole('button', { name: 'lundi' }).click();
  await dialog.getByRole('button', { name: 'mercredi' }).click();
  await capture(page, testInfo, '45-circuit-creation');
  await dialog.getByRole('button', { name: 'Créer le circuit' }).click();
  await expectToast(page, `Circuit ${code} créé`);
  await expect(visibleText(page, code)).toBeVisible();
  await expectNoClippedTable(page);

  await page.getByRole('button', { name: `Modifier le circuit ${code}` }).click();
  const edit = page.getByRole('dialog');
  await edit.getByRole('button', { name: 'vendredi' }).click();
  await edit.getByRole('button', { name: 'Enregistrer' }).click();
  await expectToast(page, `Circuit ${code} enregistré`);

  await page.getByRole('button', { name: `Archiver le circuit ${code}` }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm).toContainText(code);
  await confirm.getByRole('button', { name: 'Archiver' }).click();
  await expectToast(page, `Circuit ${code} archivé`);
  await expect(page.getByRole('button', { name: `Modifier le circuit ${code}` })).toHaveCount(0);

  await page.getByRole('switch', { name: 'Afficher les archivés' }).click();
  await expect(page).toHaveURL(/archived=1/);
  await expect(visibleText(page, code)).toBeVisible();
  await expect(visibleText(page, 'Archivé')).toBeVisible();
  await expectScreen(page, 'Circuits');
  await capture(page, testInfo, '46-circuits-archives');
});
