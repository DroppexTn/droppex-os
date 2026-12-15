// Rôles et matrice des droits (décision n° 50) à chaque taille d'écran.
import { ACCOUNTS } from '../support/env.ts';
import {
  capture,
  expect,
  expectNoHorizontalOverflow,
  expectScreen,
  navigate,
  rowLink,
  signIn,
  test,
  expectToast,
  uniqueSuffix,
} from '../support/fixtures.ts';

const DOCK = 'Niveau pour Réception quai (EDEP)';

test('créer un rôle personnalisé, modifier sa matrice puis le supprimer', async ({
  page,
}, testInfo) => {
  const roleName = `Rôle ${uniqueSuffix(testInfo)}`;
  await signIn(page, ACCOUNTS.admin);
  await navigate(page, 'Rôles et droits');
  await expectScreen(page, 'Rôles et droits');

  await page.getByRole('link', { name: 'Nouveau rôle' }).click();
  await expectScreen(page, 'Nouveau rôle');
  await page.getByRole('textbox', { name: 'Nom du rôle' }).fill(roleName);
  // Décision n° 56 : sensibilité choisie sur le rôle (Standard par défaut)
  await expect(page.getByRole('radio', { name: /^Standard/ })).toBeChecked();
  await page.getByRole('radio', { name: /^Sensible/ }).check();
  // Décision n° 59 : périmètre imposé aux comptes (Une seule agence par défaut)
  await expect(page.getByRole('radio', { name: /^Une seule agence/ })).toBeChecked();
  await page.getByRole('radio', { name: /^Plusieurs agences/ }).check();
  await page
    .getByRole('radiogroup', { name: DOCK })
    .getByRole('radio', { name: 'Lecture' })
    .click();
  await capture(page, testInfo, '30-role-creation');
  await page.getByRole('button', { name: 'Créer le rôle' }).click();

  await expectScreen(page, roleName);
  await expectToast(page, `Rôle « ${roleName} » créé`);
  await expect(page.getByRole('radio', { name: /^Sensible/ })).toBeChecked();
  await expect(page.getByRole('radio', { name: /^Plusieurs agences/ })).toBeChecked();
  await expect(
    page.getByRole('radiogroup', { name: DOCK }).getByRole('radio', { name: 'Lecture' }),
  ).toBeChecked();

  // Une modification : compteur de la barre d'enregistrement, seule la différence est envoyée
  await page
    .getByRole('radiogroup', { name: DOCK })
    .getByRole('radio', { name: 'Édition' })
    .click();
  await expect(page.getByText('1 modification')).toBeVisible();
  await capture(page, testInfo, '31-role-modification');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expectToast(page, `Rôle « ${roleName} » enregistré`);
  await expect(page.getByText('1 modification')).toBeHidden();

  await page.getByRole('button', { name: 'Supprimer le rôle' }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm).toContainText(roleName);
  await confirm.getByRole('button', { name: 'Supprimer le rôle' }).click();
  await expectScreen(page, 'Rôles et droits');
  await expectToast(page, `Rôle « ${roleName} » supprimé`);
  await expect(rowLink(page, roleName)).toHaveCount(0);
});

test('Super Admin : droits complets et verrouillés', async ({ page }, testInfo) => {
  await signIn(page, ACCOUNTS.admin);
  await navigate(page, 'Rôles et droits');
  await rowLink(page, 'Super Admin / Direction').click();
  await expectScreen(page, 'Super Admin / Direction');
  await expect(page.getByText('Rôle Super Admin', { exact: true })).toBeVisible();
  await expect(page.getByRole('radiogroup', { name: DOCK })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Supprimer le rôle' })).toHaveCount(0);
  // Décision n° 56 : le Super Admin reste toujours sensible
  await expect(page.getByRole('radio', { name: /^Sensible/ })).toBeChecked();
  await expect(page.getByRole('radio', { name: /^Sensible/ })).toBeDisabled();
  await expect(page.getByText('Le rôle Super Admin reste toujours sensible.')).toBeVisible();
  // Décision n° 59 : le Super Admin reste toujours global
  await expect(page.getByRole('radio', { name: /^Global/ })).toBeChecked();
  await expect(page.getByRole('radio', { name: /^Global/ })).toBeDisabled();
  await capture(page, testInfo, '32-role-super-admin');
});

test('décision n° 96 : la liste des rôles se parcourt par pages numérotées', async ({
  page,
}, testInfo) => {
  await signIn(page, ACCOUNTS.admin);
  await navigate(page, 'Rôles et droits');
  await expectScreen(page, 'Rôles et droits');
  // Rôles livrés : moins de 25, une seule page, sans boutons de pages
  await expect(page.getByText(/^1–(\d+) sur \1 rôles$/)).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Pagination' })).toHaveCount(0);
  // Lignes par page : 25, 50 ou 100
  await page.getByRole('combobox', { name: 'Lignes par page' }).click();
  await expect(page.getByRole('option')).toHaveText(['25', '50', '100']);
  await page.keyboard.press('Escape');
  await expectNoHorizontalOverflow(page);
  await capture(page, testInfo, '36-roles-pagination');
});
