// Verrouillage de l'écran par code PIN (décision n° 101) : réglage dans « Mon compte », verrouillage
// par le menu et par le raccourci, page cachée sans être démontée, PIN faux puis juste, rechargement.
import type { Page } from '@playwright/test';
import { screenLockAccount } from '../support/env.ts';
import { capture, expect, expectScreen, signIn, test } from '../support/fixtures.ts';

const PIN = '4827';

/** Aucune fenêtre ne défile horizontalement (les deux champs PIN tiennent à 375 px) */
async function expectDialogFits(page: Page): Promise<void> {
  const offenders = await page.getByRole('dialog').evaluate((dialog) => {
    if (dialog.scrollWidth <= dialog.clientWidth) return [];
    const box = dialog.getBoundingClientRect();
    return [...dialog.querySelectorAll('*')]
      .filter((element) => element.getBoundingClientRect().right > box.right + 0.5)
      .map((element) => `${element.tagName.toLowerCase()}.${element.getAttribute('class') ?? ''}`);
  });
  expect(offenders).toEqual([]);
}

async function unlock(page: Page, pin: string): Promise<void> {
  await page.getByRole('textbox', { name: 'Code PIN à 4 chiffres' }).fill(pin);
}

test.describe('Décision n° 101 : verrouillage de l’écran', () => {
  test('activer, verrouiller, déverrouiller sans perdre la saisie, rester verrouillé au rechargement', async ({
    page,
  }, testInfo) => {
    const account = screenLockAccount(testInfo.project.name);
    const desktop = testInfo.project.name === 'desktop';
    await signIn(page, account);

    // Désactivé par défaut : pas d'entrée dans le menu utilisateur
    const userMenu = page.getByRole('button', { name: `Menu de ${account.name}` });
    await userMenu.click();
    await expect(page.getByRole('menuitem', { name: /Verrouiller l’écran/ })).toHaveCount(0);
    await page.getByRole('menuitem', { name: 'Mon compte' }).click();
    await expectScreen(page, 'Mon compte');

    // Activer : PIN, confirmation (le focus passe tout seul au champ suivant), mot de passe
    await page.getByRole('switch', { name: 'Verrouillage de l’écran' }).click();
    const dialog = page.getByRole('dialog', { name: 'Choisir un code PIN' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Saisissez les 4 chiffres')).toHaveCount(0);
    await expectDialogFits(page);
    await dialog.getByRole('textbox', { name: /^Code PIN/ }).fill(PIN);
    await dialog.getByRole('textbox', { name: /^Confirmer le code PIN/ }).fill(PIN);
    await dialog.getByRole('textbox', { name: /^Mot de passe actuel/ }).fill(account.password);
    await capture(page, testInfo, '101-choisir-pin');
    await dialog.getByRole('button', { name: 'Activer le verrouillage' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('switch', { name: 'Verrouillage de l’écran' })).toBeChecked();
    await expectScreen(page, 'Mon compte');
    await capture(page, testInfo, '101-verrouillage-active');

    // Un formulaire en cours garde sa saisie sous le verrou
    const draft = page.getByRole('textbox', { name: 'Nouveau mot de passe', exact: true });
    await draft.fill('brouillon-en-cours');

    await userMenu.click();
    await page.getByRole('menuitem', { name: /Verrouiller l’écran/ }).click();
    const lock = page.getByRole('dialog', { name: 'Écran verrouillé' });
    await expect(lock).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Mon compte' })).toBeHidden();
    await expect(page).toHaveTitle('Écran verrouillé · Droppex');
    await expectDialogFits(page);
    await capture(page, testInfo, '101-ecran-verrouille');

    // PIN faux : essais restants ; PIN juste : la page revient telle quelle
    await unlock(page, '1111');
    await expect(lock.getByText('Code PIN incorrect. Encore 4 essais.')).toBeVisible();
    await capture(page, testInfo, '101-pin-faux');
    await unlock(page, PIN);
    await expect(lock).toBeHidden();
    await expect(draft).toHaveValue('brouillon-en-cours');

    // Raccourci clavier sur ordinateur, menu ailleurs ; recharger la page reste verrouillé
    if (desktop) {
      await page.keyboard.press('Control+Shift+L');
    } else {
      await userMenu.click();
      await page.getByRole('menuitem', { name: /Verrouiller l’écran/ }).click();
    }
    await expect(lock).toBeVisible();
    await page.reload();
    await expect(page.getByRole('dialog', { name: 'Écran verrouillé' })).toBeVisible();
    await unlock(page, PIN);
    await expectScreen(page, 'Mon compte');
  });
});
