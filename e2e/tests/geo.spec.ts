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
/** Gouvernorat renommé par chaque taille d'écran */
const RENAMED = {
  desktop: { name: 'Monastir', code: 'MONASTIR' },
  tablet: { name: 'Mahdia', code: 'MAHDIA' },
  mobile: { name: 'Tozeur', code: 'TOZEUR' },
} as const;

test('gouvernorats : recherche de zone puis zone mise en avant', async ({ page }, testInfo) => {
  await signIn(page, ACCOUNTS.admin);
  await navigate(page, 'Gouvernorats et zones');
  await expectScreen(page, 'Gouvernorats et zones');
  await expect(page.getByRole('link', { name: /Bouzid/ }).first()).toBeVisible();

  await page.getByRole('searchbox', { name: 'Rechercher une zone de livraison' }).fill('Regueb');
  await expect(page).toHaveURL(/q=Regueb/);
  await expect(rowLink(page, 'Regueb')).toBeVisible();
  await expectNoClippedTable(page);
  await capture(page, testInfo, '40-zones-recherche');

  await rowLink(page, 'Regueb').click();
  await expectScreen(page, 'Bouzid');
  await expect(page).toHaveURL(/\/geo\/governorates\/BOUZID\?zone=/);
  await expectNoClippedTable(page);
  await capture(page, testInfo, '41-gouvernorat');
});

test('zone : renommer, changer le délai et l’agence (décision n° 64)', async ({
  page,
}, testInfo) => {
  const governorate = GOVERNORATE[testInfo.project.name as keyof typeof GOVERNORATE];
  const suffix = uniqueSuffix(testInfo);
  await signIn(page, ACCOUNTS.admin);
  await navigate(page, 'Gouvernorats et zones');
  await expect(rowLink(page, governorate)).toContainText(/\d+ zones/);
  await rowLink(page, governorate).click();
  await expectScreen(page, governorate);

  const edit = page.getByRole('button', { name: /^Modifier la zone / }).first();
  const zoneName = (await edit.getAttribute('aria-label'))!.replace('Modifier la zone ', '');
  const newName = `${zoneName} ${suffix}`;
  await edit.click();
  const dialog = page.getByRole('dialog', { name: `Modifier la zone ${zoneName}` });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('textbox', { name: /Nom de la zone/ }).fill(newName);
  await dialog.getByRole('radio', { name: /Passages réguliers/ }).click();
  await dialog.getByRole('textbox', { name: /Nombre de passages/ }).fill('2');
  await expect(dialog.getByText('2 passages par semaine')).toBeVisible();
  await dialog.getByRole('combobox', { name: 'Agence' }).click();
  await page.getByRole('option', { name: 'Agence Sfax' }).click();
  await capture(page, testInfo, '42-zone-fenetre');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expectToast(page, `Zone ${newName} enregistrée`);
  await expect(dialog).toBeHidden();
  await expect(visibleText(page, newName)).toBeVisible();
  await expect(visibleText(page, '2 passages par semaine')).toBeVisible();
});

test('gouvernorat : renommer sans changer son code (décision n° 64)', async ({
  page,
}, testInfo) => {
  const governorate = RENAMED[testInfo.project.name as keyof typeof RENAMED];
  const newName = `${governorate.name} ${uniqueSuffix(testInfo)}`;
  await signIn(page, ACCOUNTS.admin);
  await navigate(page, 'Gouvernorats et zones');
  await rowLink(page, governorate.name).click();
  await expectScreen(page, governorate.name);

  await page.getByRole('button', { name: `Renommer le gouvernorat ${governorate.name}` }).click();
  const dialog = page.getByRole('dialog', { name: 'Renommer le gouvernorat' });
  await expect(
    dialog.getByText(`Le code ${governorate.code} ne change pas`, { exact: false }),
  ).toBeVisible();
  await dialog.getByRole('textbox', { name: /Nom du gouvernorat/ }).fill(newName);
  await capture(page, testInfo, '43-gouvernorat-renommer');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expectToast(page, `Gouvernorat renommé en ${newName}`);
  await expectScreen(page, newName);
  await expect(page).toHaveURL(new RegExp(`/geo/governorates/${governorate.code}`));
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

test('gouvernorat et fenêtre de zone en thème sombre', async ({ page }, testInfo) => {
  // Thème « système » par défaut : il suit le système, ici sombre
  await page.emulateMedia({ colorScheme: 'dark' });
  await signIn(page, ACCOUNTS.admin);
  await navigate(page, 'Gouvernorats et zones');
  await expect(page.locator('html')).toHaveClass(/dark/);
  await rowLink(page, 'Sousse').click();
  await expectScreen(page, 'Sousse');
  await capture(page, testInfo, '47-gouvernorat-sombre');
  await page
    .getByRole('button', { name: /^Modifier la zone / })
    .first()
    .click();
  await expect(page.getByRole('dialog', { name: /^Modifier la zone / })).toBeVisible();
  await capture(page, testInfo, '48-zone-fenetre-sombre');
});
