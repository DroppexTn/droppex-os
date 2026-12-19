// Bordereaux des colis (DS-03 §4.2 et §5.1, DS-04 §5 ; décisions n° 117 à 120) : sélectionner deux
// colis, les imprimer en A4 éco 4 par page (PDF préparé par le worker), télécharger le PDF, voir la
// pastille « Imprimé » et le filtre « Non imprimés », puis « Enregistrer et imprimer » depuis la
// création ; aux trois tailles d'écran.
import { createClientAccount, createParcel, phonePrefix } from '../support/api.ts';
import {
  capture,
  expect,
  expectNoHorizontalOverflow,
  expectScreen,
  navigate,
  signIn,
  test,
  toast,
  uniqueSuffix,
} from '../support/fixtures.ts';

test.describe('Portail : bordereaux des colis (DS-03 §5.1)', () => {
  test('imprimer une sélection, télécharger le PDF, pastille « Imprimé » et filtre', async ({
    page,
    request,
  }, testInfo) => {
    const client = await createClientAccount(request, testInfo, {
      businessName: `Bordereaux ${uniqueSuffix(testInfo)}`,
      ownerName: 'Amira Ben Salah',
    });
    const phone = (n: number) => `${phonePrefix(testInfo)}${n}${String(Date.now()).slice(-6)}`;
    const first = await createParcel(request, client, { recipientName: 'Ahmed', phone1: phone(1) });
    // Deux cartons : deux étiquettes S…-1/2 et S…-2/2
    const second = await createParcel(request, client, {
      recipientName: 'Salma',
      phone1: phone(2),
      cartonsCount: 2,
    });
    await signIn(page, {
      identifier: client.email!,
      password: client.password,
      name: client.ownerName,
    });

    await navigate(page, 'Gestion des colis');
    await expectScreen(page, 'Gestion des colis');
    for (const parcel of [first, second])
      await page
        .getByRole('checkbox', { name: `Sélectionner le colis ${parcel.ref}` })
        .filter({ visible: true })
        .check();
    const bar = page.getByRole('region', { name: '2 colis sélectionnés' });
    await expect(bar).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await capture(page, testInfo, 'p30-selection-bordereaux');
    await bar.getByRole('button', { name: 'Imprimer les bordereaux' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('Bordereaux de 2 colis');
    await dialog.getByText('A4 éco · 4').click();
    await expect(dialog).toContainText('3 bordereaux · 1 page A4');
    await capture(page, testInfo, 'p31-format-bordereaux');
    await dialog.getByRole('button', { name: 'Préparer les bordereaux' }).click();
    await expect(dialog.getByText('Vos bordereaux sont prêts.')).toBeVisible({ timeout: 30_000 });
    await capture(page, testInfo, 'p32-bordereaux-prets');

    const download = page.waitForEvent('download');
    await dialog.getByRole('link', { name: 'Télécharger le PDF' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/^bordereaux-\d{4}-\d{2}-\d{2}\.pdf$/);
    const bytes = await (await file.createReadStream()).toArray();
    const pdf = Buffer.concat(bytes as Buffer[]);
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    await dialog.getByRole('button', { name: 'Fermer' }).first().click();

    // Décision n° 119 : les deux colis portent « Imprimé », la sélection est vidée
    await expect(page.getByRole('region', { name: /sélectionnés/ })).toBeHidden();
    await expect(page.getByText('Imprimé', { exact: true }).filter({ visible: true })).toHaveCount(
      2,
    );
    // Filtre « Non imprimés » : plus rien
    await page.getByRole('combobox', { name: 'Impression' }).click();
    await page.getByRole('option', { name: 'Non imprimés' }).click();
    await expect(page).toHaveURL(/printed=false/);
    await expect(page.getByText('Aucun colis trouvé')).toBeVisible();
  });

  test('« Enregistrer et imprimer » depuis Créer colis, puis la fiche', async ({
    page,
    request,
  }, testInfo) => {
    const client = await createClientAccount(request, testInfo, {
      businessName: `Imprimer ${uniqueSuffix(testInfo)}`,
      ownerName: 'Amira Ben Salah',
    });
    await signIn(page, {
      identifier: client.email!,
      password: client.password,
      name: client.ownerName,
    });
    await navigate(page, 'Créer colis');
    await expectScreen(page, 'Créer colis');
    await page
      .getByRole('textbox', { name: 'Mobile 1' })
      .fill(`${phonePrefix(testInfo)}7${String(Date.now()).slice(-6)}`);
    await page.getByRole('textbox', { name: 'Nom du destinataire' }).fill('Ahmed Ben Ali');
    await page.getByRole('combobox', { name: 'Gouvernorat' }).click();
    await page.getByRole('option', { name: 'Sousse', exact: true }).click();
    await page.getByRole('combobox', { name: 'Délégation' }).click();
    await page.getByRole('option').first().click();
    await page.getByRole('textbox', { name: /Adresse/ }).fill('12 rue de la plage');
    await page.getByRole('textbox', { name: /Contre-remboursement/ }).fill('80');
    await page.getByRole('combobox', { name: 'Type de marchandise' }).click();
    await page.getByRole('option', { name: 'Cosmétique' }).click();
    await page.getByRole('button', { name: 'Enregistrer et imprimer' }).click();

    const created = toast(page, /Colis S\d{10} créé/);
    await expect(created).toBeVisible();
    const ref = (await created.innerText()).match(/S\d{10}/)![0];
    const dialog = page.getByRole('dialog', { name: `Bordereau du colis ${ref}` });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Préparer les bordereaux' }).click();
    await expect(dialog.getByText('Vos bordereaux sont prêts.')).toBeVisible({ timeout: 30_000 });
    // Sur mobile, « Ouvrir le PDF » remplace « Imprimer »
    await expect(
      dialog
        .getByRole('button', { name: 'Imprimer', exact: true })
        .or(dialog.getByRole('link', { name: 'Ouvrir le PDF' })),
    ).toBeVisible();
    await dialog.getByRole('button', { name: 'Fermer' }).first().click();

    await expectScreen(page, ref);
    await expect(page.getByText(/^Imprimé le /)).toBeVisible();
  });
});
