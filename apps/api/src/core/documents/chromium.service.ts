import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { chromium, type Browser } from 'playwright-core';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';

export interface PdfOptions {
  /** Format de la feuille ; les marges sont celles du CSS `@page` du gabarit */
  format: 'A4';
}

/**
 * Rendu PDF par Chromium sans écran (DAT §4 « Documents ») : **une seule instance**, lancée à la
 * première demande puis réutilisée (jamais un lancement par document), un contexte isolé par rendu.
 * Toute requête réseau du document est coupée : le gabarit porte tout en `data:` (polices, logos,
 * codes-barres en SVG). Chargé seulement dans le worker lourd (file `documents`), jamais dans l'API.
 */
@Injectable()
export class ChromiumService implements OnModuleDestroy {
  private readonly logger = new Logger('Chromium');
  private browser: Promise<Browser> | null = null;

  constructor(@Inject(ENV) private readonly env: Env) {}

  async renderPdf(html: string, options: PdfOptions): Promise<Buffer> {
    const browser = await this.getBrowser();
    const context = await browser.newContext({ javaScriptEnabled: false });
    try {
      await context.route('**/*', (route) =>
        route.request().url().startsWith('data:') ? route.continue() : route.abort(),
      );
      const page = await context.newPage();
      await page.setContent(html, { waitUntil: 'load' });
      return await page.pdf({
        format: options.format,
        printBackground: true,
        preferCSSPageSize: true,
      });
    } finally {
      await context.close();
    }
  }

  private getBrowser(): Promise<Browser> {
    if (!this.browser) {
      const launching = chromium
        .launch({
          // Image Docker : Chromium d'Alpine ; développement et tests : celui de Playwright (e2e/)
          ...(this.env.CHROMIUM_PATH && { executablePath: this.env.CHROMIUM_PATH }),
          // Conteneur sans espaces de noms utilisateur : bac à sable de Chromium impossible
          chromiumSandbox: !this.env.CHROMIUM_NO_SANDBOX,
        })
        .then((browser) => {
          // Chromium arrêté (mémoire, plantage) : relancé à la demande suivante
          browser.on('disconnected', () => {
            if (this.browser === launching) this.browser = null;
          });
          return browser;
        });
      launching.catch(() => {
        if (this.browser === launching) this.browser = null;
      });
      this.browser = launching;
    }
    return this.browser;
  }

  async onModuleDestroy(): Promise<void> {
    const browser = this.browser;
    this.browser = null;
    if (!browser) return;
    try {
      await (await browser).close();
    } catch (error) {
      this.logger.warn(`Fermeture de Chromium : ${(error as Error).name}`);
    }
  }
}
