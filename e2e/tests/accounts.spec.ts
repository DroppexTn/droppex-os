// Comptes clients (DS-07 §6.1, décisions n° 70 à 88) à chaque taille d'écran.
import type { APIRequestContext, Page, TestInfo } from '@playwright/test';
import {
  createClientAccount,
  createShop,
  createTeamMember,
  image,
  phonePrefix,
} from '../support/api.ts';
import { ACCOUNTS } from '../support/env.ts';
import {
  capture,
  expect,
  expectNoHorizontalOverflow,
  expectScreen,
  expectToast,
  navigate,
  rowLink,
  signIn,
  test,
  uniqueSuffix,
} from '../support/fixtures.ts';

/** Téléphone unique par taille d'écran (les trois tailles tournent en parallèle) */
const uniquePhone = (testInfo: TestInfo) =>
  `${phonePrefix(testInfo)}${String(Date.now()).slice(-7)}`;

/** Action du menu « Actions » : menu déroulant dès 640 px, feuille en bas de l'écran sur téléphone */
function actionItem(page: Page, testInfo: TestInfo, name: string | RegExp) {
  return testInfo.project.name === 'mobile'
    ? page.getByRole('dialog', { name: 'Actions' }).getByRole('button', { name })
    : page.getByRole('menuitem', { name });
}

/** RIB valide (décision n° 91) : 18 chiffres suivis de la clé, 97 − (18 chiffres × 100 mod 97) */
const RIB_BASE = '080080000123456789';
const RIB = RIB_BASE + (97n - ((BigInt(RIB_BASE) * 100n) % 97n)).toString().padStart(2, '0');

/**
 * Crée un compte personne physique Lite avec une image de CIN, accès copiés ; en virement
 * (`transfer`), avec le RIB et sa copie (décision n° 91). Avec `salesRep`, l’auteur (à Validation)
 * choisit le commercial responsable ; sans, il le devient d’office (décision n° 93). En Pack Prépayé
 * (`prepaid`), avec le nombre de livraisons du pack (DS-07 §3.1, décision n° 97). Sans e-mail
 * (`withoutEmail`, décision n° 98), les accès ne peuvent être que copiés. Renvoie son nom.
 */
async function createAccount(
  page: Page,
  testInfo: TestInfo,
  {
    screenshots = false,
    transfer = false,
    prepaid = false,
    withoutEmail = false,
    salesRep,
  }: {
    screenshots?: boolean;
    transfer?: boolean;
    prepaid?: boolean;
    withoutEmail?: boolean;
    salesRep?: string;
  } = {},
): Promise<string> {
  const suffix = uniqueSuffix(testInfo);
  const business = `Boutique ${suffix}`;

  await navigate(page, 'Comptes clients');
  await expectScreen(page, 'Comptes clients');
  // En-tête de page, et aussi l'état vide quand aucun compte n'existe encore
  await page.getByRole('link', { name: 'Nouveau compte' }).first().click();
  await expectScreen(page, 'Nouveau compte client');
  if (screenshots) await capture(page, testInfo, '60-compte-client-creation');

  // Rien de saisi : erreurs sous les champs, le premier reçoit le focus
  await page.getByRole('button', { name: 'Créer le compte' }).click();
  await expect(page.getByText('Ajouter au moins une image de la CIN.')).toBeVisible();
  // Focus sur le premier champ en erreur
  await expect(page.locator(':focus')).toHaveAttribute('aria-invalid', 'true');
  if (screenshots) await capture(page, testInfo, '61-compte-client-erreurs');

  // Décision n° 92 : agence Sousse, 8 DT et 3 DT proposés d'office (paramètres du serveur)
  await expect(page.getByRole('combobox', { name: 'Agence' })).toContainText('Sousse');
  await expect(page.getByRole('textbox', { name: 'Coût de livraison' })).toHaveValue('8,000');
  await expect(page.getByRole('textbox', { name: 'Coût de retour' })).toHaveValue('3,000');
  if (salesRep) {
    // Décision n° 93 : choix obligatoire parmi les commerciaux qui couvrent l’agence
    await expect(page.getByText('Choisissez le commercial responsable')).toBeVisible();
    await page.getByRole('combobox', { name: 'Commercial responsable' }).click();
    await page.getByRole('option', { name: salesRep, exact: true }).click();
  } else {
    await expect(page.getByRole('textbox', { name: 'Commercial responsable' })).toHaveAttribute(
      'readonly',
      '',
    );
  }
  await page.getByRole('textbox', { name: 'Nom du propriétaire' }).fill(`Propriétaire ${suffix}`);
  await page.getByRole('textbox', { name: 'Nom commercial' }).fill(business);
  await page.getByRole('textbox', { name: 'CIN' }).fill('01234567');
  // Décision n° 92 : le calendrier s'ouvre sur janvier 1990, rien n'est rempli avant un choix
  await page.getByRole('button', { name: 'Choisir dans le calendrier' }).click();
  await expect(page.getByRole('grid')).toBeVisible();
  if (screenshots) await capture(page, testInfo, '71-compte-client-calendrier');
  await page.keyboard.press('Escape');
  await page.getByRole('textbox', { name: 'Date de naissance' }).fill('01/05/1990');
  // CIN : première zone de dépôt (pièce exigée d'une personne physique)
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles([image('cin-recto.png')]);
  await expect(page.getByText(/Envoyé/).first()).toBeVisible();

  const phone = uniquePhone(testInfo);
  await page.getByRole('textbox', { name: 'Téléphone 1' }).fill(phone);
  if (!withoutEmail) {
    await page
      .getByRole('textbox', { name: 'E-mail' })
      .fill(`client-${suffix.toLowerCase()}@droppex.test`);
  }
  await page.getByRole('combobox', { name: 'Gouvernorat' }).click();
  await page.getByRole('option', { name: 'Sousse', exact: true }).click();
  await page.getByRole('combobox', { name: 'Délégation' }).click();
  await page.getByRole('option').first().click();
  await page
    .getByRole('textbox', { name: 'Adresse', exact: true })
    .fill('Avenue Habib Bourguiba 10');
  await page.getByRole('textbox', { name: 'Coût de livraison' }).fill('7,500');
  await page.getByRole('textbox', { name: 'Coût de retour' }).fill('4');
  // Décision n° 92 : réseau choisi dans la liste, avec son logo
  await page.getByRole('button', { name: 'Ajouter un lien' }).click();
  await page.getByRole('combobox', { name: 'Réseau' }).click();
  await page.getByRole('option', { name: 'Instagram' }).click();
  await page
    .getByRole('textbox', { name: 'Lien' })
    .fill(`https://instagram.com/${suffix.toLowerCase()}`);
  if (screenshots) await capture(page, testInfo, '70-compte-client-reseaux');
  if (prepaid) {
    // DS-07 §3.1 : l'explication du mode choisi reste écrite sous le champ
    const mode = page.getByRole('combobox', { name: 'Mode de facturation' });
    await expect(mode).toHaveAccessibleDescription(/déduits à chaque virement du COD/);
    await mode.click();
    await page.getByRole('option', { name: 'Pack prépayé' }).click();
    await expect(mode).toHaveAccessibleDescription(/Livraisons payées d’avance/);
    await page.getByRole('textbox', { name: 'Nombre de livraisons du pack' }).fill('100');
    if (screenshots) await capture(page, testInfo, '76-compte-client-pack-prepaye');
  }
  if (transfer) {
    await page.getByRole('combobox', { name: 'Reversement du COD' }).click();
    await page.getByRole('option', { name: 'Virement bancaire' }).click();
    await page.getByRole('textbox', { name: 'RIB' }).fill(RIB);
    // Zone du RIB : seconde zone d'envoi de la page (après la CIN)
    await page
      .locator('input[type="file"]')
      .nth(1)
      .setInputFiles([image('rib.png')]);
    await expect(page.getByText(/Envoyé/)).toHaveCount(2);
    await capture(page, testInfo, '69-compte-client-virement');
  }
  if (withoutEmail) {
    // Décision n° 98 : sans e-mail, « Envoyer par e-mail » est indisponible, la copie est retenue
    await expect(page.getByRole('radio', { name: /Envoyer par e-mail/ })).toBeDisabled();
    await expect(page.getByRole('radio', { name: /Copier les accès/ })).toBeChecked();
    await expect(
      page.getByText('Ajoutez un e-mail au compte pour envoyer les accès ainsi.'),
    ).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await capture(page, testInfo, '77-compte-client-sans-email');
  } else {
    await page.getByRole('radio', { name: /Copier les accès/ }).check();
  }
  if (screenshots) await capture(page, testInfo, '62-compte-client-rempli');
  await page.getByRole('button', { name: 'Créer le compte' }).click();

  // Décision n° 70 : mot de passe montré une seule fois, avec le lien du portail
  const dialog = page.getByRole('dialog', { name: `Accès de ${business}` });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('textbox')).toHaveValue(/Mot de passe provisoire : \S+/);
  await expect(dialog.getByRole('textbox')).toHaveValue(/\/login/);
  if (withoutEmail) {
    // Décision n° 98 : identifiant de connexion = téléphone 1, en 8 chiffres sans indicatif
    await expect(dialog.getByRole('textbox')).toHaveValue(new RegExp(`Identifiant : ${phone}\n`));
  }
  if (screenshots) await capture(page, testInfo, '63-compte-client-acces');
  await dialog.getByRole('button', { name: 'Terminé' }).click();

  await expectScreen(page, business);
  return business;
}

test('décision n° 86 : le Commercial crée, modifie un compte client et gère ses pièces', async ({
  page,
}, testInfo) => {
  await signIn(page, ACCOUNTS.commercial);
  const business = await createAccount(page, testInfo, { screenshots: true, prepaid: true });
  await capture(page, testInfo, '64-compte-client-fiche');
  // DS-07 §3.1, décision n° 97 : nombre de livraisons du pack relu sur la fiche
  await expect(page.getByRole('textbox', { name: 'Nombre de livraisons du pack' })).toHaveValue(
    '100',
  );

  // Fiche : seuls les champs changés partent
  await page.getByRole('textbox', { name: 'Note' }).fill('Client suivi par l’agence de Sousse');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expectToast(page, 'Fiche enregistrée');

  // Adresse de ramassage remplacée (décision n° 87)
  await page.getByRole('tab', { name: 'Adresse de ramassage' }).click();
  await expect(page).toHaveURL(/tab=pickup/);
  await page.getByRole('textbox', { name: 'Libellé' }).fill('Entrepôt');
  await page.getByRole('textbox', { name: 'Adresse de ramassage' }).fill('Zone industrielle 4');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expectToast(page, 'Adresse de ramassage enregistrée');
  await expectScreen(page, business);
  await capture(page, testInfo, '65-compte-client-ramassage');

  // Pièces jointes : la dernière image exigée ne se retire pas ; ajout puis retrait
  await page.getByRole('tab', { name: /Pièces jointes/ }).click();
  await expect(page.getByRole('button', { name: 'Retirer CIN 1' })).toBeDisabled();
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles([image('cin-verso.png')]);
  await page.getByRole('button', { name: 'Ajouter 1 fichier' }).click();
  await expectToast(page, '1 fichier ajouté');
  await expect(page.getByRole('button', { name: 'Retirer CIN 2' })).toBeEnabled();
  await page.getByRole('button', { name: 'Voir CIN 1' }).first().click();
  await expect(page.getByRole('dialog', { name: 'CIN 1' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expectScreen(page, business);
  await capture(page, testInfo, '66-compte-client-pieces');
  await page.getByRole('button', { name: 'Retirer CIN 2' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Retirer l’image' }).click();
  await expectToast(page, 'Image retirée');
  await expect(page.getByRole('button', { name: 'Retirer CIN 2' })).toBeHidden();

  // Désactiver et supprimer demandent la Validation (Directeur Commercial, Super Admin)
  await page.getByRole('button', { name: `Actions du compte ${business}` }).click();
  await expect(actionItem(page, testInfo, /Supprimer le compte/)).toBeDisabled();
  await page.keyboard.press('Escape');

  // Liste : la ligne du compte ouvre sa fiche
  await navigate(page, 'Comptes clients');
  await expectScreen(page, 'Comptes clients');
  await page.getByRole('searchbox', { name: 'Rechercher un compte client' }).fill(business);
  await expect(rowLink(page, business)).toBeVisible();
  await capture(page, testInfo, '67-comptes-clients');
  await rowLink(page, business).click();
  await expectScreen(page, business);
});

test('décision n° 98 : compte client sans e-mail, accès copiés, envoi par e-mail grisé', async ({
  page,
}, testInfo) => {
  await signIn(page, ACCOUNTS.commercial);
  const business = await createAccount(page, testInfo, { withoutEmail: true });
  await page.getByRole('button', { name: `Actions du compte ${business}` }).click();
  const byEmail = actionItem(page, testInfo, /Envoyer les accès par e-mail/);
  await expect(byEmail).toBeDisabled();
  await expect(byEmail).toContainText('Aucun e-mail sur ce compte');
  await expect(actionItem(page, testInfo, /Copier les accès/)).toBeEnabled();
  await capture(page, testInfo, '78-compte-client-sans-email-actions');
  await page.keyboard.press('Escape');
});

test('décisions n° 67 et 79 : le Super Admin désactive, réactive puis supprime un compte client', async ({
  page,
}, testInfo) => {
  await signIn(page, ACCOUNTS.admin);
  const business = await createAccount(page, testInfo, {
    transfer: true,
    salesRep: ACCOUNTS.commercial.name,
  });

  // Décision n° 93 : filtre « Commercial » de la liste, réservé à la Validation
  await navigate(page, 'Comptes clients');
  await expectScreen(page, 'Comptes clients');
  await page.getByRole('combobox', { name: 'Commercial', exact: true }).click();
  await page.getByRole('option', { name: ACCOUNTS.commercial.name, exact: true }).click();
  await expect(page).toHaveURL(/salesRepId=/);
  await expect(rowLink(page, business)).toBeVisible();
  await capture(page, testInfo, '72-comptes-clients-filtre-commercial');
  await rowLink(page, business).click();
  await expectScreen(page, business);
  await expect(page.getByRole('combobox', { name: 'Commercial responsable' })).toContainText(
    ACCOUNTS.commercial.name,
  );

  // Décision n° 91 : RIB lu sur la fiche, copie du RIB exigée en virement
  await expect(page.getByRole('textbox', { name: 'RIB' })).toHaveValue(
    `${RIB.slice(0, 2)} ${RIB.slice(2, 5)} ${RIB.slice(5, 18)} ${RIB.slice(18)}`,
  );
  await page.getByRole('tab', { name: /Pièces jointes/ }).click();
  await expect(page.getByRole('button', { name: 'Retirer RIB 1' })).toBeDisabled();
  await capture(page, testInfo, '68-compte-client-rib');
  await page.getByRole('tab', { name: 'Informations' }).click();

  const openActions = () =>
    page.getByRole('button', { name: `Actions du compte ${business}` }).click();

  // Décision n° 94 : changement d’offre depuis la fiche, Lite puis Pro
  await openActions();
  await actionItem(page, testInfo, /Passer en Pro Sender/).click();
  const offerDialog = page.getByRole('alertdialog');
  await capture(page, testInfo, '73-compte-client-offre');
  await offerDialog.getByRole('button', { name: 'Passer en Pro Sender' }).click();
  await expectToast(page, 'Compte passé en Pro Sender');
  await expect(page.getByText('Pro Sender').first()).toBeVisible();

  await openActions();
  await actionItem(page, testInfo, /Désactiver le compte/).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Désactiver le compte' }).click();
  await expectToast(page, 'Compte désactivé');
  await expect(page.getByText('Désactivé').first()).toBeVisible();

  await openActions();
  await actionItem(page, testInfo, /Réactiver le compte/).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Réactiver le compte' }).click();
  await expectToast(page, 'Compte réactivé');

  // Suppression confirmée par le code à 6 chiffres recopié (décision n° 67)
  await openActions();
  await actionItem(page, testInfo, /Supprimer le compte/).click();
  const dialog = page.getByRole('alertdialog');
  const code = (await dialog.getByTestId('delete-code').textContent())?.replace(/\D/g, '') ?? '';
  await dialog.getByRole('textbox', { name: 'Code de confirmation' }).fill(code);
  await dialog.getByRole('button', { name: 'Supprimer le compte' }).click();
  await expectToast(page, `Compte ${business} supprimé`);
  await expectScreen(page, 'Comptes clients');
});

/**
 * Crée `count` comptes par l'API (`createClientAccount` de support/api.ts), tous nommés « `prefix` n »
 * pour les retrouver par la recherche. Commercial responsable : l'admin lui-même.
 */
async function createAccountsByApi(
  request: APIRequestContext,
  testInfo: TestInfo,
  prefix: string,
  count: number,
) {
  const digits = `${phonePrefix(testInfo)}${String(Date.now()).slice(-5)}`;
  for (let i = 1; i <= count; i++) {
    const n = String(i).padStart(2, '0');
    await createClientAccount(request, testInfo, {
      businessName: `${prefix} ${n}`,
      phone: `${digits}${n}`,
      email: `${prefix.toLowerCase().replace(/\s+/g, '-')}-${n}@droppex.test`,
    });
  }
}

test('décisions n° 104 et 105 : onglet « Boutiques » d’un compte Pro, gelé sur un compte Lite', async ({
  page,
  request,
}, testInfo) => {
  await signIn(page, ACCOUNTS.admin);
  const pro = await createClientAccount(request, testInfo, {
    businessName: `Groupe ${uniqueSuffix(testInfo)}`,
    offer: 'PRO',
  });
  await page.goto(`/accounts/${pro.id}?tab=shops`);
  await expectScreen(page, pro.businessName);
  await expect(page.getByRole('tab', { name: 'Boutiques (0)' })).toBeVisible();
  await expect(page.getByText('Aucune boutique')).toBeVisible();

  // DS-04 §10 : nom commercial et logo ; création depuis la fiche, sans validation (décision n° 104)
  await page.getByRole('button', { name: 'Ajouter une boutique' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nouvelle boutique' });
  await dialog.getByRole('textbox', { name: 'Nom commercial' }).fill('Maison Amira');
  await dialog.locator('input[type="file"]').setInputFiles([image('logo.png')]);
  await expect(dialog.getByText(/Logo envoyé/)).toBeVisible();
  await capture(page, testInfo, '79-compte-client-boutique-creation');
  await dialog.getByRole('button', { name: 'Créer la boutique' }).click();
  await expectToast(page, 'Boutique créée');
  await expect(page.getByRole('tab', { name: 'Boutiques (1)' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Logo de Maison Amira' })).toBeVisible();
  await expectScreen(page, pro.businessName);
  await capture(page, testInfo, '80-compte-client-boutiques');

  // Nom unique dans le compte, sans tenir compte de la casse
  await page.getByRole('button', { name: 'Ajouter une boutique' }).click();
  await dialog.getByRole('textbox', { name: 'Nom commercial' }).fill('MAISON AMIRA');
  await dialog.getByRole('button', { name: 'Créer la boutique' }).click();
  await expect(dialog.getByText('Une boutique de ce compte porte déjà ce nom')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  // Modification puis suppression douce (décision n° 67)
  await page.getByRole('button', { name: 'Modifier la boutique Maison Amira' }).click();
  const editDialog = page.getByRole('dialog', { name: 'Modifier la boutique' });
  await editDialog.getByRole('textbox', { name: 'Nom commercial' }).fill('Maison Amira Déco');
  await editDialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expectToast(page, 'Boutique modifiée');
  await expect(page.getByText('Maison Amira Déco')).toBeVisible();
  await page.getByRole('button', { name: 'Supprimer la boutique Maison Amira Déco' }).click();
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Supprimer la boutique' })
    .click();
  await expectToast(page, 'Boutique supprimée');
  await expect(page.getByRole('tab', { name: 'Boutiques (0)' })).toBeVisible();

  // Décision n° 105 : compte Lite, boutiques gelées
  const lite = await createClientAccount(request, testInfo, {
    businessName: `Lite ${uniqueSuffix(testInfo)}`,
  });
  await page.goto(`/accounts/${lite.id}?tab=shops`);
  await expectScreen(page, lite.businessName);
  await expect(page.getByText('Compte Dropship Lite : boutiques gelées')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ajouter une boutique' })).toBeDisabled();
  await capture(page, testInfo, '81-compte-client-boutiques-lite');
});

test('décisions n° 106 et 107 : onglet « Équipe » d’un compte Pro en lecture, gelé sur un compte Lite', async ({
  page,
  request,
}, testInfo) => {
  await signIn(page, ACCOUNTS.admin);
  const pro = await createClientAccount(request, testInfo, {
    businessName: `Équipe ${uniqueSuffix(testInfo)}`,
    offer: 'PRO',
  });
  const shop = await createShop(request, pro, 'Boutique Nord');
  await createTeamMember(request, testInfo, pro, {
    displayName: 'Amel Confirmatrice',
    subAccountIds: [shop.id],
  });
  await page.goto(`/accounts/${pro.id}?tab=team`);
  await expectScreen(page, pro.businessName);
  await expect(page.getByRole('tab', { name: 'Équipe (1)' })).toBeVisible();
  // Propriétaire en tête, collaborateur avec son profil et sa boutique ; aucune action (DS-04 §3)
  const team = page.getByRole('tabpanel');
  await expect(team.getByText(pro.ownerName, { exact: true })).toBeVisible();
  await expect(team.getByText('Propriétaire', { exact: true })).toBeVisible();
  await expect(team.getByText('Amel Confirmatrice')).toBeVisible();
  await expect(team.getByText('Confirmateur (Pro)', { exact: true })).toBeVisible();
  await expect(team.getByText('Boutique Nord')).toBeVisible();
  await expect(team.getByText('Jamais connecté')).toBeVisible();
  await expect(team.getByRole('button', { name: /Ajouter/ })).toHaveCount(0);
  await capture(page, testInfo, '82-compte-client-equipe');

  // Décision n° 107 : compte Lite, équipe gelée
  const lite = await createClientAccount(request, testInfo, {
    businessName: `Lite équipe ${uniqueSuffix(testInfo)}`,
  });
  await page.goto(`/accounts/${lite.id}?tab=team`);
  await expectScreen(page, lite.businessName);
  await expect(page.getByText('Compte Dropship Lite : équipe gelée')).toBeVisible();
  await expect(page.getByText('Aucun collaborateur')).toBeVisible();
});

test('décision n° 96 : la liste des comptes clients se parcourt par pages numérotées', async ({
  page,
  request,
}, testInfo) => {
  const prefix = `Pagination ${uniqueSuffix(testInfo)}`;
  await createAccountsByApi(request, testInfo, prefix, 26);
  await signIn(page, ACCOUNTS.admin);
  await page.goto(`/accounts?q=${encodeURIComponent(prefix)}`);
  await expectScreen(page, 'Comptes clients');

  // Page 1 : 25 lignes par défaut, les plus récentes d'abord
  await expect(page.getByText('1–25 sur 26 comptes')).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Lignes par page' })).toContainText('25');
  await expect(rowLink(page, `Ouvrir le compte ${prefix} 26`)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Page précédente' })).toBeDisabled();
  await expectNoHorizontalOverflow(page);
  await capture(page, testInfo, '75-comptes-clients-pagination');

  // Page suivante : présente à toutes les tailles (numéros remplacés par « 1 / 2 » sur téléphone)
  await page.getByRole('button', { name: 'Page suivante' }).click();
  await expect(page.getByText('26–26 sur 26 comptes')).toBeVisible();
  await expect(page).toHaveURL(/[?&]page=2/);
  await expect(rowLink(page, `Ouvrir le compte ${prefix} 01`)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Dernière page' })).toBeDisabled();
  if (testInfo.project.name === 'mobile') {
    await expect(page.getByRole('button', { name: 'Aller à la page 1' })).toBeHidden();
  } else {
    await expect(page.getByRole('button', { name: 'Aller à la page 2' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  }
  await expectNoHorizontalOverflow(page);

  // « Précédent » du navigateur : retour en page 1, puis « Suivant » de nouveau en page 2
  await page.goBack();
  await expect(page.getByText('1–25 sur 26 comptes')).toBeVisible();
  await expect(page).not.toHaveURL(/[?&]page=/);
  await page.goForward();
  await expect(page.getByText('26–26 sur 26 comptes')).toBeVisible();

  // Adresse invalide (ancienne taille 10, page inconnue) : corrigée, 25 lignes
  await page.goto(`/accounts?q=${encodeURIComponent(prefix)}&page=abc&pageSize=10`);
  await expect(page.getByText('1–25 sur 26 comptes')).toBeVisible();
  await expect(page).not.toHaveURL(/page=|pageSize=/);

  // 50 lignes par page (choix 25, 50, 100 : plus de 10) : une seule page, retour en page 1
  await page.getByRole('combobox', { name: 'Lignes par page' }).click();
  await expect(page.getByRole('option')).toHaveText(['25', '50', '100']);
  await page.getByRole('option', { name: '50' }).click();
  await expect(page.getByText('1–26 sur 26 comptes')).toBeVisible();
  await expect(page).not.toHaveURL(/[?&]page=/);
  await expect(page.getByRole('navigation', { name: 'Pagination' })).toHaveCount(0);
});

test('DAT §9 : un compte créé ailleurs apparaît dans la liste ouverte, sans recharger', async ({
  page,
  request,
}, testInfo) => {
  const prefix = `Direct ${uniqueSuffix(testInfo)}`;
  await signIn(page, ACCOUNTS.admin);
  await page.goto(`/accounts?q=${encodeURIComponent(prefix)}`);
  await expectScreen(page, 'Comptes clients');
  // Temps réel connecté : la cloche ne signale aucune interruption
  await expect(page.getByRole('button', { name: 'Notifications', exact: true })).toBeVisible();
  await expect(rowLink(page, `Ouvrir le compte ${prefix} 01`)).toHaveCount(0);

  // Création par une autre session (l'admin en est le commercial responsable : salle user:{id})
  await createAccountsByApi(request, testInfo, prefix, 1);

  // Outbox → worker → Socket.IO → liste rechargée, sans action sur la page
  await expect(rowLink(page, `Ouvrir le compte ${prefix} 01`)).toBeVisible({ timeout: 15_000 });
  await expectNoHorizontalOverflow(page);
});

test('DAT §10 : sans la fonction « Comptes clients », le menu ne la montre pas', async ({
  page,
}) => {
  await signIn(page, ACCOUNTS.chefDepot);
  await expect(page.getByRole('link', { name: 'Comptes clients', exact: true })).toHaveCount(0);
});
