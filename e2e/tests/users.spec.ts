// Administration des comptes (décision n° 50) à chaque taille d'écran.
import type { APIRequestContext, Page, TestInfo } from '@playwright/test';
import { ACCOUNTS, API_URL, E2E_PASSWORD } from '../support/env.ts';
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

/**
 * Décision n° 61 : action du menu « Actions » de la fiche, menu déroulant à partir de 640 px,
 * feuille en bas de l'écran sur téléphone.
 */
function actionItem(page: Page, testInfo: TestInfo, name: string | RegExp) {
  return testInfo.project.name === 'mobile'
    ? page.getByRole('dialog', { name: 'Actions' }).getByRole('button', { name })
    : page.getByRole('menuitem', { name });
}

test('créer un compte puis gérer son profil, ses rôles, son périmètre et sa sécurité', async ({
  page,
}, testInfo) => {
  const suffix = uniqueSuffix(testInfo);
  const name = `Agent ${suffix}`;
  const email = `agent-${suffix.toLowerCase()}@droppex.test`;

  await signIn(page, ACCOUNTS.admin);
  await navigate(page, 'Comptes');
  await expectScreen(page, 'Comptes');
  // Liste chargée, en pages (décision n° 96) : l’admin peut être sur une autre page
  await expect(page.getByText(/^1–\d+ sur \d+ comptes$/)).toBeVisible();

  // Création : erreurs sous les champs, puis compte créé
  await page.getByRole('link', { name: 'Nouveau compte' }).click();
  await expectScreen(page, 'Nouveau compte');
  await capture(page, testInfo, '20-compte-creation');
  await page.getByRole('button', { name: 'Créer le compte' }).click();
  await expect(page.getByText('Champ obligatoire').first()).toBeVisible();
  // Le premier champ en erreur reçoit le focus et reste à l'écran
  await expect(page.getByRole('textbox', { name: 'Nom affiché' })).toBeFocused();
  await expect(page.getByRole('textbox', { name: 'Nom affiché' })).toBeInViewport();
  await capture(page, testInfo, '21-compte-creation-erreurs');

  await page.getByRole('textbox', { name: 'Nom affiché' }).fill(name);
  // Décision n° 102 : pas de mot de passe à saisir ; sans e-mail, seule la copie des accès est possible
  await expect(page.getByRole('textbox', { name: 'Mot de passe provisoire' })).toHaveCount(0);
  await expect(page.getByRole('radio', { name: /Envoyer par e-mail/ })).toBeDisabled();
  await expect(page.getByRole('radio', { name: /Copier les accès/ })).toBeChecked();
  await page.getByRole('textbox', { name: 'E-mail' }).fill(email);
  await expect(page.getByRole('radio', { name: /Envoyer par e-mail/ })).toBeChecked();
  await page.getByRole('checkbox', { name: /^Chef Dépôt/ }).check();
  // Décision n° 55 : rôle non sensible, 2FA non proposée
  await expect(page.getByRole('switch', { name: '2FA activée' })).not.toBeChecked();
  // Décision n° 59 : le rôle impose le périmètre (Chef Dépôt : une seule agence)
  await expect(page.getByText(/^Imposé par Chef Dépôt\./)).toBeVisible();
  await page.getByRole('combobox', { name: 'Choisir l’agence' }).click();
  await page.getByRole('option', { name: /Sousse/ }).click();
  await capture(page, testInfo, '21a-compte-creation-acces');
  await page.getByRole('button', { name: 'Créer le compte' }).click();

  await expectScreen(page, name);
  await expectToast(page, `Compte de ${name} créé, accès envoyés à ${email}`);
  await capture(page, testInfo, '22-compte-profil');

  // Profil : nouveau nom
  const renamed = `${name} B`;
  await page.getByRole('textbox', { name: 'Nom affiché' }).fill(renamed);
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expectToast(page, 'Profil enregistré');
  await expect(page.getByRole('heading', { level: 1, name: renamed })).toBeVisible();

  // Rôles et périmètre
  await page.getByRole('tab', { name: 'Rôles et périmètre' }).click();
  await expect(page).toHaveURL(/tab=access/);
  await page.getByRole('checkbox', { name: /^Magasinier/ }).check();
  await page.getByRole('button', { name: 'Enregistrer' }).first().click();
  await expectToast(page, 'Rôles et périmètre enregistrés');
  await expect(page.getByText('Droits effectifs')).toBeVisible();
  await expectScreen(page, renamed);
  await capture(page, testInfo, '23-compte-acces');

  // Sécurité : 2FA activée sur le compte, sessions, désactivation puis réactivation
  await page.getByRole('tab', { name: 'Sécurité' }).click();
  await expect(page).toHaveURL(/tab=security/);
  await expect(
    page.getByRole('switch', { name: 'Mots de passe faibles autorisés' }),
  ).not.toBeChecked();
  await page.getByRole('switch', { name: '2FA activée' }).click();
  await expect(page.getByText('Le compte sera déconnecté', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Enregistrer' }).first().click();
  await expectToast(page, '2FA enregistrée');

  await page.getByRole('textbox', { name: 'Nouveau mot de passe' }).fill(`${E2E_PASSWORD}x`);
  await page.getByRole('button', { name: 'Réinitialiser' }).click();
  await expectToast(page, `Mot de passe de ${renamed} réinitialisé`);

  await page.getByRole('button', { name: 'Déconnecter toutes les sessions' }).click();
  const revoke = page.getByRole('alertdialog');
  await expect(revoke).toContainText(`${renamed} devra se reconnecter`);
  await capture(page, testInfo, '24-compte-confirmation');
  await revoke.getByRole('button', { name: 'Déconnecter toutes les sessions' }).click();
  await expectToast(page, 'Sessions fermées');

  await capture(page, testInfo, '25-compte-securite');

  // Décision n° 61 : menu Actions de la fiche (désactiver, réactiver, accès, suppression)
  const actions = page.getByRole('button', { name: `Actions sur le compte ${renamed}` });
  await actions.click();
  await capture(page, testInfo, '25a-compte-menu-actions');
  await actionItem(page, testInfo, 'Désactiver le compte').click();
  const disable = page.getByRole('alertdialog');
  await expect(disable).toContainText('toutes ses sessions ouvertes seront fermées');
  await disable.getByRole('button', { name: 'Désactiver' }).click();
  await expectToast(page, 'Compte désactivé');
  await expect(page.getByText('Désactivé', { exact: true }).first()).toBeVisible();
  await actions.click();
  await actionItem(page, testInfo, 'Réactiver le compte').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Réactiver' }).click();
  await expectToast(page, 'Compte réactivé');

  await actions.click();
  await actionItem(page, testInfo, /Envoyer les accès par e-mail/).click();
  await expect(page.getByRole('alertdialog')).toContainText(email);
  await page.getByRole('alertdialog').getByRole('button', { name: 'Envoyer les accès' }).click();
  await expectToast(page, `Accès envoyés à ${email}`);

  await actions.click();
  await actionItem(page, testInfo, /Copier les accès/).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Générer les accès' }).click();
  const share = page.getByRole('dialog', { name: `Accès de ${renamed}` });
  await expect(share.getByRole('textbox', { name: 'Message à envoyer' })).toHaveValue(
    new RegExp(`Identifiant : ${email}[\\s\\S]*Mot de passe provisoire : [a-z2-9]{8}\\n`),
  );
  await expect(share.getByRole('link', { name: 'Ouvrir WhatsApp' })).toBeVisible();
  await capture(page, testInfo, '25b-compte-acces-a-copier');
  await share.getByRole('button', { name: 'Terminé' }).click();
  await expect(share).toBeHidden();
  await expectScreen(page, renamed);

  // Retour à la liste : recherche par nom
  await navigate(page, 'Comptes');
  await page.getByRole('searchbox', { name: 'Rechercher un compte' }).fill(suffix);
  await expect(page).toHaveURL(new RegExp(`q=${suffix}`, 'i'));
  await expect(rowLink(page, renamed)).toBeVisible();
  await expect(rowLink(page, ACCOUNTS.admin.name)).toBeHidden();
  await capture(page, testInfo, '26-comptes-recherche');

  // Suppression douce, confirmée par le code affiché : le compte disparaît de la liste
  await rowLink(page, renamed).click();
  await expectScreen(page, renamed);
  await actions.click();
  await actionItem(page, testInfo, 'Supprimer le compte').click();
  const remove = page.getByRole('alertdialog', { name: 'Supprimer ce compte ?' });
  const confirmDelete = remove.getByRole('button', { name: 'Supprimer le compte' });
  await expect(confirmDelete).toBeDisabled();
  const code = (await remove.getByTestId('delete-code').textContent())!.trim();
  await remove.getByRole('textbox', { name: 'Code de confirmation' }).fill(code);
  await capture(page, testInfo, '26a-compte-suppression');
  await confirmDelete.click();
  await expectToast(page, `Compte ${renamed} supprimé`);
  await expectScreen(page, 'Comptes');
  await page.getByRole('searchbox', { name: 'Rechercher un compte' }).fill(suffix);
  await expect(rowLink(page, renamed)).toBeHidden();
});

test('décision n° 50 : téléphone déjà utilisé, l’erreur va sous le téléphone et la page y défile', async ({
  page,
}, testInfo) => {
  const suffix = uniqueSuffix(testInfo);
  // Numéro propre à chaque taille d'écran et à chaque lancement
  const project = ['desktop', 'tablet', 'mobile'].indexOf(testInfo.project.name) + 1;
  const phone = `2${project}${String(Date.now() % 1e6).padStart(6, '0')}`;

  async function createWithPhone(name: string) {
    await page.goto('/admin/users/new');
    await expectScreen(page, 'Nouveau compte');
    await page.getByRole('textbox', { name: 'Nom affiché' }).fill(name);
    await page.getByRole('textbox', { name: 'Téléphone' }).fill(phone);
    await page.getByRole('checkbox', { name: /^Chef Dépôt/ }).check();
    await page.getByRole('combobox', { name: 'Choisir l’agence' }).click();
    await page.getByRole('option', { name: /Sousse/ }).click();
    await page.getByRole('button', { name: 'Créer le compte' }).click();
  }

  await signIn(page, ACCOUNTS.admin);
  await createWithPhone(`Tel ${suffix}`);
  // Décision n° 102 : sans e-mail, les accès s'affichent une seule fois, identifiant en 8 chiffres
  const share = page.getByRole('dialog', { name: `Accès de Tel ${suffix}` });
  await expect(share.getByRole('textbox', { name: 'Message à envoyer' })).toHaveValue(
    new RegExp(`Identifiant : ${phone}\\nMot de passe provisoire : [a-z2-9]{8}\\n`),
  );
  await capture(page, testInfo, '21b-compte-creation-acces-a-copier');
  await share.getByRole('button', { name: 'Terminé' }).click();
  await expectScreen(page, `Tel ${suffix}`);

  await createWithPhone(`Tel bis ${suffix}`);
  const phoneField = page.getByRole('textbox', { name: 'Téléphone' });
  await expect(page.getByText('Téléphone déjà utilisé par un autre compte')).toBeVisible();
  await expect(phoneField).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByRole('textbox', { name: 'E-mail' })).not.toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await expect(phoneField).toBeFocused();
  await expect(phoneField).toBeInViewport();
  await capture(page, testInfo, '21c-compte-telephone-pris');
});

test('décision n° 50 garde-fou 2 : son propre compte est en lecture seule', async ({
  page,
}, testInfo) => {
  await signIn(page, ACCOUNTS.admin);
  await navigate(page, 'Comptes');
  // Liste en pages (décision n° 96) : son compte peut être plus loin, on le cherche par son nom
  await page.getByRole('searchbox').fill(ACCOUNTS.admin.name);
  await rowLink(page, ACCOUNTS.admin.name).click();
  await expectScreen(page, ACCOUNTS.admin.name);
  await expect(page.getByText('Votre propre compte').first()).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Nom affiché' })).toBeDisabled();
  // Décision n° 61 : pas de menu Actions sur son propre compte
  await expect(page.getByRole('button', { name: /^Actions sur le compte/ })).toHaveCount(0);
  await capture(page, testInfo, '27-compte-soi-meme');
});

/** Crée `count` comptes Magasinier du hub SOUSSE par l'API, tous nommés « `prefix` n » */
async function createUsersByApi(request: APIRequestContext, prefix: string, count: number) {
  const url = (path: string) => `${API_URL}/api/v1${path}`;
  // Contexte de requêtes à part : son cookie de session ne touche pas le navigateur
  const login = await request.post(url('/auth/login'), {
    headers: { 'X-Droppex-Client': 'backoffice' },
    data: { identifier: ACCOUNTS.admin.identifier, password: ACCOUNTS.admin.password },
  });
  expect(login.ok()).toBe(true);
  const headers = { Authorization: `Bearer ${(await login.json()).accessToken}` };
  const get = async <T>(path: string): Promise<T> => {
    const response = await request.get(url(path), { headers });
    expect(response.ok(), path).toBe(true);
    return (await response.json()) as T;
  };
  const branch = (await get<{ id: string; code: string }[]>('/branches')).find(
    (b) => b.code === 'SOUSSE',
  )!;
  const role = (await get<{ id: string; code: string | null }[]>('/admin/roles')).find(
    (r) => r.code === 'MAGASINIER',
  )!;
  const slug = prefix.toLowerCase().replace(/\s+/g, '-');
  for (let i = 1; i <= count; i++) {
    const n = String(i).padStart(2, '0');
    const response = await request.post(url('/admin/users'), {
      headers,
      data: {
        audience: 'STAFF',
        displayName: `${prefix} ${n}`,
        email: `${slug}-${n}@droppex.test`,
        credentialsDelivery: 'COPY',
        roleIds: [role.id],
        scopes: [{ scopeType: 'BRANCH', scopeId: branch.id }],
        mfaEnabled: false,
      },
    });
    expect(response.status(), await response.text()).toBe(201);
  }
}

test('décision n° 96 : la liste des comptes se parcourt par pages numérotées', async ({
  page,
  request,
}, testInfo) => {
  const prefix = `Pagination ${uniqueSuffix(testInfo)}`;
  await createUsersByApi(request, prefix, 26);
  await signIn(page, ACCOUNTS.admin);
  await page.goto(`/admin/users?q=${encodeURIComponent(prefix)}`);
  await expectScreen(page, 'Comptes');

  // Page 1 : 25 lignes, les plus récentes d'abord, plus de bouton « Afficher plus »
  await expect(page.getByText('1–25 sur 26 comptes')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Afficher plus' })).toHaveCount(0);
  await expect(rowLink(page, `${prefix} 26`)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Page précédente' })).toBeDisabled();
  await expectNoHorizontalOverflow(page);
  await capture(page, testInfo, '25-comptes-pagination');

  await page.getByRole('button', { name: 'Page suivante' }).click();
  await expect(page.getByText('26–26 sur 26 comptes')).toBeVisible();
  await expect(page).toHaveURL(/[?&]page=2/);
  await expect(rowLink(page, `${prefix} 01`)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Dernière page' })).toBeDisabled();
  await expectNoHorizontalOverflow(page);
});
