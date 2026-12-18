import { test as base, expect, type Locator, type Page, type TestInfo } from '@playwright/test';
import { MAILPIT_URL, type Account } from './env.ts';

/** Largeur du tiroir de navigation : sous 768 px (guide UI/UX §5.2) */
export const isNarrow = (page: Page) => (page.viewportSize()?.width ?? 1440) < 768;

/** Taille d'écran du projet (`desktop`, `tablet`, `mobile`), pour les projets du portail aussi */
export const viewportName = (testInfo: TestInfo) => testInfo.project.name.replace(/^portal-/, '');

/** Suffixe unique par test et par taille d'écran (les trois tailles tournent en parallèle) */
export const uniqueSuffix = (testInfo: TestInfo) =>
  `${viewportName(testInfo).slice(0, 3)}${Date.now().toString(36).slice(-5)}`.toUpperCase();

/**
 * Chaque test échoue sur une erreur JavaScript de la page ou un `console.error` (avertissements de
 * React compris). Les réponses 4xx attendues de l'API (401 au démarrage, 403, 404) ne comptent pas.
 */
export const test = base.extend<{ consoleGuard: void }>({
  consoleGuard: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on('pageerror', (error) => problems.push(`pageerror : ${error.message}`));
      page.on('console', (message) => {
        if (message.type() !== 'error') return;
        const text = message.text();
        if (text.startsWith('Failed to load resource')) return;
        problems.push(`console.error : ${text}`);
      });
      await use();
      expect(problems, 'erreurs dans la console du navigateur').toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

/** Formulaire de connexion (sans attendre la suite) */
export async function submitLogin(page: Page, account: Account): Promise<void> {
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'E-mail ou téléphone' }).fill(account.identifier);
  await page.getByRole('textbox', { name: 'Mot de passe', exact: true }).fill(account.password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
}

/** Connexion d'un compte sans double authentification, jusqu'au tableau de bord */
export async function signIn(page: Page, account: Account): Promise<void> {
  await submitLogin(page, account);
  await expect(page.getByRole('heading', { level: 1, name: 'Tableau de bord' })).toBeVisible();
}

/** Ouvre un écran par le menu : barre latérale, ou tiroir sous 768 px (fermé après navigation) */
export async function navigate(page: Page, label: string): Promise<void> {
  if (isNarrow(page)) {
    await page.getByRole('button', { name: 'Ouvrir le menu' }).click();
    const drawer = page.getByRole('dialog');
    await drawer.getByRole('link', { name: label, exact: true }).click();
    await expect(drawer).toBeHidden();
  } else {
    await page
      .getByRole('navigation', { name: 'Navigation principale' })
      .getByRole('link', { name: label, exact: true })
      .click();
  }
}

/** Page affichée : titre H1, aucun squelette restant, aucun débordement horizontal */
export async function expectScreen(page: Page, title: string | RegExp): Promise<void> {
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await expectNoClippedTable(page);
}

/** La page ne défile jamais horizontalement (guide UI/UX §5.2 : aucun débordement à 375 px) */
export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => {
    const root = document.documentElement;
    if (root.scrollWidth <= root.clientWidth + 1) return null;
    // Premier élément qui dépasse, pour le message d'erreur
    const culprit = [...document.querySelectorAll<HTMLElement>('body *')].find((element) => {
      const box = element.getBoundingClientRect();
      return box.width > 0 && box.right > root.clientWidth + 1;
    });
    return {
      scrollWidth: root.scrollWidth,
      clientWidth: root.clientWidth,
      culprit: culprit
        ? `${culprit.tagName.toLowerCase()}.${culprit.className.toString().slice(0, 120)}`
        : null,
    };
  });
  expect(overflow, 'débordement horizontal de la page').toBeNull();
}

/** Aucun tableau visible plus large que son cadre (colonnes coupées par un cadre arrondi) */
export async function expectNoClippedTable(page: Page): Promise<void> {
  const clipped = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('[data-slot="table"]')]
      .filter((table) => table.offsetParent !== null)
      .filter((table) => {
        const frame = table.closest<HTMLElement>('.rounded-2xl') ?? table.parentElement!;
        return table.scrollWidth > frame.clientWidth + 1;
      })
      .map((table) => table.querySelector('caption')?.textContent ?? 'tableau'),
  );
  expect(clipped, 'tableaux plus larges que leur cadre').toEqual([]);
}

/** Capture pleine page, rangée par taille d'écran (screenshots/<taille>/<nom>.png) */
export async function capture(page: Page, testInfo: TestInfo, name: string): Promise<void> {
  // Attendre la fin des animations (tiroirs, fenêtres, notifications)
  await page.waitForTimeout(350);
  await page.screenshot({
    path: `screenshots/${testInfo.project.name}/${name}.png`,
    fullPage: true,
    animations: 'disabled',
  });
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Accès à la fiche d'une ligne de liste, seulement parmi les éléments visibles : ligne de tableau
 * nommée (`rowLabel` de `DataTable`, ex. « Ouvrir le compte de … », ≥ 1024 px), lien « Ouvrir … »
 * du tableau, ou carte entière (en dessous)
 */
export const rowLink = (page: Page, name: string): Locator => {
  const pattern = new RegExp(escapeRegExp(name));
  return page
    .getByRole('link', { name: pattern })
    .or(page.getByRole('row', { name: pattern }).and(page.locator('tr[aria-label]')))
    .filter({ visible: true })
    .first();
};

/** Texte visible (le tableau et les cartes portent le même texte, un seul est affiché) */
export const visibleText = (page: Page, text: string): Locator =>
  page.getByText(text).filter({ visible: true }).first();

/** Notification (sonner) contenant ce texte */
export const toast = (page: Page, text: string | RegExp): Locator =>
  page.locator('[data-sonner-toast]').filter({ hasText: text });

/**
 * Vérifie la notification puis la ferme, comme le ferait l'utilisateur : sur mobile elle
 * occupe le bas de l'écran en pleine largeur (guide UI/UX §6.8) et couvrirait les boutons.
 */
export async function expectToast(page: Page, text: string | RegExp): Promise<void> {
  const notification = toast(page, text);
  await expect(notification).toBeVisible();
  await notification.getByRole('button', { name: 'Fermer la notification' }).click();
  await expect(notification).toBeHidden();
}

interface MailpitMessage {
  ID: string;
  Created: string;
  To: { Address: string }[];
}

/** Dernier code de connexion reçu par cette adresse depuis `since` (Mailpit, décision n° 48) */
export async function lastMfaCode(address: string, since: number): Promise<string> {
  for (let attempt = 0; attempt < 40; attempt++) {
    const search = await fetch(
      `${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${address}"`)}&limit=5`,
    );
    const { messages } = (await search.json()) as { messages: MailpitMessage[] };
    const message = messages.find((m) => new Date(m.Created).getTime() >= since - 1000);
    if (message) {
      const detail = (await (
        await fetch(`${MAILPIT_URL}/api/v1/message/${message.ID}`)
      ).json()) as {
        Text: string;
      };
      const code = /\b(\d{6})\b/.exec(detail.Text)?.[1];
      if (code) return code;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`aucun code reçu pour ${address}`);
}
