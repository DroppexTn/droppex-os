// Référentiel géographique et circuits (module geo) à chaque taille d'écran.
import type { Page, TestInfo } from '@playwright/test';
import { ACCOUNTS, API_URL } from '../support/env.ts';
import {
  capture,
  expect,
  expectNoClippedTable,
  expectNoHorizontalOverflow,
  expectScreen,
  navigate,
  rowLink,
  signIn,
  test,
  expectToast,
  uniqueSuffix,
  visibleText,
} from '../support/fixtures.ts';

/**
 * Action du menu « Actions » de la fiche d'un circuit : menu déroulant à partir de 640 px, feuille
 * en bas de l'écran sur téléphone (même menu que la fiche d'un compte).
 */
async function circuitAction(page: Page, testInfo: TestInfo, code: string, name: string) {
  await sheetAction(page, testInfo, `Actions du circuit ${code}`, name);
}

/** Action du menu « Actions » d'une fiche (circuit, agence), nommé par `menu`. */
async function sheetAction(page: Page, testInfo: TestInfo, menu: string, name: string) {
  await page.getByRole('button', { name: menu }).click();
  const item =
    testInfo.project.name === 'mobile'
      ? page.getByRole('dialog', { name: 'Actions' }).getByRole('button', { name })
      : page.getByRole('menuitem', { name });
  await item.click();
}

/** Gouvernorat modifié par chaque taille d'écran (les trois tournent en parallèle) */
const GOVERNORATE = { desktop: 'Kairouan', tablet: 'Gabès', mobile: 'Gafsa' } as const;
/** Gouvernorat renommé par chaque taille d'écran */
const RENAMED = {
  desktop: { name: 'Monastir', code: 'MONASTIR' },
  tablet: { name: 'Mahdia', code: 'MAHDIA' },
  mobile: { name: 'Tozeur', code: 'TOZEUR' },
} as const;

test('gouvernorats : recherche de délégation puis délégation mise en avant', async ({
  page,
}, testInfo) => {
  await signIn(page, ACCOUNTS.admin);
  await navigate(page, 'Gouvernorats et délégations');
  await expectScreen(page, 'Gouvernorats et délégations');
  await expect(page.getByRole('link', { name: /Bouzid/ }).first()).toBeVisible();

  await page.getByRole('searchbox', { name: 'Rechercher une délégation' }).fill('Regueb');
  await expect(page).toHaveURL(/q=Regueb/);
  await expect(rowLink(page, 'Regueb')).toBeVisible();
  // Résultats groupés par gouvernorat
  await expect(page.getByRole('heading', { level: 3, name: /Bouzid/ })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Gouvernorats' })).toHaveCount(0);
  await expectNoClippedTable(page);
  await capture(page, testInfo, '40-delegations-recherche');

  await rowLink(page, 'Regueb').click();
  await expectScreen(page, 'Bouzid');
  await expect(page).toHaveURL(/\/geo\/governorates\/BOUZID\?delegation=/);
  await expect(visibleText(page, 'Sans circuit')).toBeVisible();
  await expectNoClippedTable(page);
  await capture(page, testInfo, '41-gouvernorat');
});

test('délégation : renommer, sans délai ni agence dans la fenêtre (décisions n° 64 et 65)', async ({
  page,
}, testInfo) => {
  const governorate = GOVERNORATE[testInfo.project.name as keyof typeof GOVERNORATE];
  const suffix = uniqueSuffix(testInfo);
  await signIn(page, ACCOUNTS.admin);
  await navigate(page, 'Gouvernorats et délégations');
  await expect(rowLink(page, governorate)).toContainText(/\d+ délégations/);
  await rowLink(page, governorate).click();
  await expectScreen(page, governorate);

  const edit = page.getByRole('button', { name: /^Modifier la délégation / }).first();
  const delegationName = (await edit.getAttribute('aria-label'))!.replace(
    'Modifier la délégation ',
    '',
  );
  const newName = `${delegationName} ${suffix}`;
  await edit.click();
  const dialog = page.getByRole('dialog', { name: `Modifier la délégation ${delegationName}` });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/Délai de livraison/)).toHaveCount(0);
  // Circuit existant à choisir directement (décision n° 66)
  await expect(dialog.getByRole('combobox', { name: /Circuit/ })).toBeVisible();
  await dialog.getByRole('textbox', { name: /Nom de la délégation/ }).fill(newName);
  await capture(page, testInfo, '42-delegation-fenetre');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expectToast(page, `Délégation ${newName} enregistrée`);
  await expect(dialog).toBeHidden();
  await expect(visibleText(page, newName)).toBeVisible();
});

test('gouvernorat : renommer sans changer son code (décision n° 64)', async ({
  page,
}, testInfo) => {
  const governorate = RENAMED[testInfo.project.name as keyof typeof RENAMED];
  const newName = `${governorate.name} ${uniqueSuffix(testInfo)}`;
  await signIn(page, ACCOUNTS.admin);
  await navigate(page, 'Gouvernorats et délégations');
  await rowLink(page, governorate.name).click();
  await expectScreen(page, governorate.name);

  await page.getByRole('button', { name: `Modifier le gouvernorat ${governorate.name}` }).click();
  const dialog = page.getByRole('dialog', { name: 'Modifier le gouvernorat' });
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

test('agences : créer, ouvrir, modifier puis supprimer une agence (décision n° 68)', async ({
  page,
}, testInfo) => {
  const suffix = uniqueSuffix(testInfo);
  const code = `E2E_${suffix}`;
  const name = `Agence ${suffix}`;
  await signIn(page, ACCOUNTS.admin);
  await navigate(page, 'Agences');
  await expectScreen(page, 'Agences');
  await expect(rowLink(page, 'Agence Sousse (Hub Central)')).toBeVisible();
  await expectNoClippedTable(page);
  // La liste n'a pas d'action : la modification se fait sur la fiche de l'agence
  await expect(page.getByRole('button', { name: /^Modifier l’agence/ })).toHaveCount(0);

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
  // Menu « Actions » de la fiche, le même que celui d'un compte
  await sheetAction(page, testInfo, `Actions de l’agence ${name}`, 'Modifier l’agence');
  const edit = page.getByRole('dialog');
  // Le code n'est plus modifiable après la création
  await expect(edit.getByRole('textbox', { name: 'Code' })).not.toBeEditable();
  await edit.getByRole('textbox', { name: 'Nom' }).fill(`${name} B`);
  await edit.getByRole('button', { name: 'Enregistrer' }).click();
  await expectToast(page, `Agence ${name} B enregistrée`);
  await expectScreen(page, `${name} B`);
  await capture(page, testInfo, '44-agence-fiche');

  // Suppression douce, confirmée par le code affiché : l'agence disparaît de la liste
  await sheetAction(page, testInfo, `Actions de l’agence ${name} B`, 'Supprimer l’agence');
  const remove = page.getByRole('alertdialog', { name: 'Supprimer cette agence ?' });
  const confirmDelete = remove.getByRole('button', { name: 'Supprimer l’agence' });
  await expect(confirmDelete).toBeDisabled();
  const deleteCode = (await remove.getByTestId('delete-code').textContent())!.trim();
  await remove.getByRole('textbox', { name: 'Code de confirmation' }).fill(deleteCode);
  await capture(page, testInfo, '44a-agence-suppression');
  await confirmDelete.click();
  await expectToast(page, `Agence ${name} B supprimée`);
  await expectScreen(page, 'Agences');
  await expect(rowLink(page, `${name} B`)).toBeHidden();
});

test('agence : ses circuits dans le même tableau, la ligne ouvre la fiche du circuit', async ({
  page,
}, testInfo) => {
  const suffix = uniqueSuffix(testInfo);
  const branchName = `Agence C${suffix}`;
  const code = `AGC-${suffix}`;
  await signIn(page, ACCOUNTS.admin);
  await navigate(page, 'Agences');
  await page.getByRole('button', { name: 'Nouvelle agence' }).click();
  const create = page.getByRole('dialog');
  await create.getByRole('textbox', { name: 'Code' }).fill(`E2E_C${suffix}`);
  await create.getByRole('textbox', { name: 'Nom' }).fill(branchName);
  await create.getByRole('radio', { name: 'Agence' }).check();
  await create.getByRole('button', { name: 'Créer l’agence' }).click();
  await expectScreen(page, branchName);
  const branchUrl = page.url();

  await navigate(page, 'Circuits');
  await page.getByRole('button', { name: 'Nouveau circuit' }).first().click();
  const circuit = page.getByRole('dialog');
  await circuit.getByRole('combobox', { name: 'Agence' }).click();
  await page.getByRole('option', { name: branchName }).click();
  await circuit.getByRole('textbox', { name: 'Code' }).fill(code);
  await circuit.getByRole('textbox', { name: 'Nom' }).fill(`Circuit ${suffix}`);
  await circuit.getByRole('button', { name: 'Créer le circuit' }).click();
  await expectToast(page, `Circuit ${code} créé`);

  await page.goto(branchUrl);
  await expectScreen(page, branchName);
  await expect(visibleText(page, 'Aucune délégation')).toBeVisible();
  await expectNoClippedTable(page);
  await capture(page, testInfo, '52-agence-circuits');
  await rowLink(page, `Ouvrir le circuit ${code}`).click();
  await expectScreen(page, `Circuit ${suffix}`);
  await expect(page).toHaveURL(/\/circuits\/[0-9a-f-]+$/);
});

test('circuits : créer, modifier les jours puis supprimer depuis la fiche (décision n° 69)', async ({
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
  // La liste n'a plus d'actions : modifier et supprimer se font sur la fiche du circuit
  await expect(page.getByRole('button', { name: `Actions du circuit ${code}` })).toHaveCount(0);

  await rowLink(page, code).click();
  await expectScreen(page, `Circuit ${suffix}`);
  await page.getByRole('button', { name: `Actions du circuit ${code}` }).click();
  await capture(page, testInfo, '45b-circuit-actions');
  await page.keyboard.press('Escape');
  await circuitAction(page, testInfo, code, 'Modifier le circuit');
  const edit = page.getByRole('dialog');
  await edit.getByRole('button', { name: 'vendredi' }).click();
  await edit.getByRole('button', { name: 'Enregistrer' }).click();
  await expectToast(page, `Circuit ${code} enregistré`);

  // Suppression douce, confirmée par le code affiché : retour à la liste, le circuit n'y est plus
  await circuitAction(page, testInfo, code, 'Supprimer le circuit');
  const remove = page.getByRole('alertdialog', { name: 'Supprimer ce circuit ?' });
  await expect(remove).toContainText(code);
  const confirmDelete = remove.getByRole('button', { name: 'Supprimer le circuit' });
  await expect(confirmDelete).toBeDisabled();
  const deleteCode = (await remove.getByTestId('delete-code').textContent())!.trim();
  await remove.getByRole('textbox', { name: 'Code de confirmation' }).fill(deleteCode);
  await capture(page, testInfo, '46-circuit-suppression');
  await confirmDelete.click();
  await expectToast(page, `Circuit ${code} supprimé`);
  await expectScreen(page, 'Circuits');
  await expect(page.getByRole('switch', { name: /archivés/ })).toHaveCount(0);
  await expect(rowLink(page, code)).toHaveCount(0);
});

/** Gouvernorat où chaque taille d'écran rattache une délégation depuis sa fenêtre */
const DIRECT_GOVERNORATE = { desktop: 'Zaghouan', tablet: 'Nabeul', mobile: 'Manouba' } as const;

test('délégation : choisir un circuit existant depuis sa fenêtre (décision n° 66)', async ({
  page,
}, testInfo) => {
  const suffix = uniqueSuffix(testInfo);
  const code = `DIR-${suffix}`;
  const governorate = DIRECT_GOVERNORATE[testInfo.project.name as keyof typeof DIRECT_GOVERNORATE];
  await signIn(page, ACCOUNTS.admin);
  await navigate(page, 'Circuits');
  await page.getByRole('button', { name: 'Nouveau circuit' }).first().click();
  const create = page.getByRole('dialog');
  await create.getByRole('combobox', { name: 'Agence' }).click();
  await page.getByRole('option', { name: 'Agence Tunis' }).click();
  await create.getByRole('textbox', { name: 'Code' }).fill(code);
  await create.getByRole('textbox', { name: 'Nom' }).fill(`Circuit ${suffix}`);
  await create.getByRole('button', { name: 'Créer le circuit' }).click();
  await expectToast(page, `Circuit ${code} créé`);

  await navigate(page, 'Gouvernorats et délégations');
  await rowLink(page, governorate).click();
  await expectScreen(page, governorate);
  const edit = page.getByRole('button', { name: /^Modifier la délégation / }).first();
  const delegationName = (await edit.getAttribute('aria-label'))!.replace(
    'Modifier la délégation ',
    '',
  );
  await edit.click();
  const dialog = page.getByRole('dialog', { name: `Modifier la délégation ${delegationName}` });
  await dialog.getByRole('combobox', { name: /Circuit/ }).click();
  await page.getByRole('option', { name: new RegExp(code) }).click();
  await expect(dialog.getByText('Agence : Agence Tunis')).toBeVisible();
  await capture(page, testInfo, '51-delegation-circuit-choix');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expectToast(page, `Délégation ${delegationName} enregistrée`);
  await expect(dialog).toBeHidden();
  await expect(visibleText(page, code)).toBeVisible();
  await expectNoClippedTable(page);
});

/** Gouvernorat où chaque taille d'écran prend ses délégations */
const CIRCUIT_GOVERNORATE = { desktop: 'Siliana', tablet: 'Kébili', mobile: 'Tataouine' } as const;

test('circuit : rattacher puis retirer des délégations (décision n° 65)', async ({
  page,
}, testInfo) => {
  const suffix = uniqueSuffix(testInfo);
  const code = `DEL-${suffix}`;
  const governorate =
    CIRCUIT_GOVERNORATE[testInfo.project.name as keyof typeof CIRCUIT_GOVERNORATE];
  await signIn(page, ACCOUNTS.admin);
  await navigate(page, 'Circuits');
  await page.getByRole('button', { name: 'Nouveau circuit' }).first().click();
  const create = page.getByRole('dialog');
  await create.getByRole('combobox', { name: 'Agence' }).click();
  await page.getByRole('option', { name: 'Agence Tunis' }).click();
  await create.getByRole('textbox', { name: 'Code' }).fill(code);
  await create.getByRole('textbox', { name: 'Nom' }).fill(`Circuit ${suffix}`);
  await expect(create.getByText('Urbaine quotidienne · J+1 · passage 6 j/7')).toBeVisible();
  await create.getByRole('button', { name: 'lundi' }).click();
  // Zone A : 6 passages par semaine prévus, simple indication
  await expect(create.getByText(/La zone A prévoit un passage 6 jours sur 7/)).toBeVisible();
  await create.getByRole('button', { name: 'Créer le circuit' }).click();
  await expectToast(page, `Circuit ${code} créé`);

  await rowLink(page, `Ouvrir le circuit ${code}`).click();
  await expectScreen(page, `Circuit ${suffix}`);
  await expect(page).toHaveURL(/\/circuits\/[0-9a-f-]+$/);
  await expect(visibleText(page, 'Aucune délégation')).toBeVisible();

  await page.getByRole('button', { name: 'Ajouter des délégations' }).first().click();
  const picker = page.getByRole('dialog', { name: `Ajouter des délégations au circuit ${code}` });
  await picker.getByRole('combobox', { name: 'Gouvernorat' }).click();
  await page.getByRole('option', { name: new RegExp(`^${governorate}`) }).click();
  const list = picker.getByRole('list', { name: `Délégations de ${governorate}` });
  const boxes = list.getByRole('checkbox', { disabled: false });
  await boxes.nth(0).check();
  await boxes.nth(1).check();
  await expect(picker.getByText('2 sélectionnées')).toBeVisible();
  await capture(page, testInfo, '49-circuit-delegations-choix');
  await picker.getByRole('button', { name: 'Ajouter 2 délégations' }).click();
  await expectToast(page, `2 délégations ajoutées au circuit ${code}`);
  await expect(picker).toBeHidden();
  await expectNoClippedTable(page);

  const remove = page
    .getByRole('button', { name: /^Retirer la délégation / })
    .filter({ visible: true });
  await expect(remove).toHaveCount(2);
  const removed = (await remove.first().getAttribute('aria-label'))!.replace(
    'Retirer la délégation ',
    '',
  );
  await capture(page, testInfo, '50-circuit-fiche');
  await remove.first().click();
  const confirm = page.getByRole('alertdialog', { name: `Retirer ${removed} du circuit ?` });
  await expect(confirm).toContainText(code);
  await capture(page, testInfo, '50b-circuit-retrait-confirmation');
  await confirm.getByRole('button', { name: 'Retirer' }).click();
  await expectToast(page, `Délégation ${removed} retirée du circuit`);
  await expect(remove).toHaveCount(1);

  // L'agence de la délégation restante vient du circuit
  await navigate(page, 'Gouvernorats et délégations');
  await rowLink(page, governorate).click();
  await expect(visibleText(page, code)).toBeVisible();
  await expect(visibleText(page, 'Agence Tunis')).toBeVisible();
});

test('gouvernorat et fenêtre de délégation en thème sombre', async ({ page }, testInfo) => {
  // Thème « système » par défaut : il suit le système, ici sombre
  await page.emulateMedia({ colorScheme: 'dark' });
  await signIn(page, ACCOUNTS.admin);
  await navigate(page, 'Gouvernorats et délégations');
  await expect(page.locator('html')).toHaveClass(/dark/);
  await rowLink(page, 'Sousse').click();
  await expectScreen(page, 'Sousse');
  await capture(page, testInfo, '47-gouvernorat-sombre');
  await page
    .getByRole('button', { name: /^Modifier la délégation / })
    .first()
    .click();
  await expect(page.getByRole('dialog', { name: /^Modifier la délégation / })).toBeVisible();
  await capture(page, testInfo, '48-delegation-fenetre-sombre');
});

test('décision n° 96 : la liste des circuits se parcourt par pages numérotées', async ({
  page,
  request,
}, testInfo) => {
  // 11 circuits de l'agence de Gafsa, créés par l'API (contexte à part : cookie non partagé)
  const url = (path: string) => `${API_URL}/api/v1${path}`;
  const login = await request.post(url('/auth/login'), {
    headers: { 'X-Droppex-Client': 'backoffice' },
    data: { identifier: ACCOUNTS.admin.identifier, password: ACCOUNTS.admin.password },
  });
  expect(login.ok()).toBe(true);
  const headers = { Authorization: `Bearer ${(await login.json()).accessToken}` };
  const branches = (await (await request.get(url('/branches'), { headers })).json()) as {
    id: string;
    code: string;
  }[];
  const gafsa = branches.find((b) => b.code === 'GAFSA')!;
  const suffix = uniqueSuffix(testInfo);
  for (let i = 1; i <= 11; i++) {
    const n = String(i).padStart(2, '0');
    const response = await request.post(url('/circuits'), {
      headers,
      data: {
        branchId: gafsa.id,
        code: `PG-${suffix}-${n}`,
        name: `Pagination ${suffix} ${n}`,
        zone: 'B',
        openDays: [1, 3, 5],
      },
    });
    expect(response.status(), await response.text()).toBe(201);
  }

  await signIn(page, ACCOUNTS.admin);
  await page.goto(`/circuits?branchId=${gafsa.id}&pageSize=10`);
  await expectScreen(page, 'Circuits');
  await expect(page.getByText(/^1–10 sur \d+ circuits$/)).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await capture(page, testInfo, '46-circuits-pagination');

  await page.getByRole('button', { name: 'Page suivante' }).click();
  await expect(page.getByText(/^11–\d+ sur \d+ circuits$/)).toBeVisible();
  await expect(page).toHaveURL(/[?&]page=2/);
  await expectNoHorizontalOverflow(page);

  // Changer d'agence revient à la page 1
  const branch = page.getByRole('combobox', { name: 'Agence' });
  await branch.click();
  await page.getByRole('option', { name: 'Toutes les agences' }).click();
  await expect(page).not.toHaveURL(/[?&]page=/);
});
