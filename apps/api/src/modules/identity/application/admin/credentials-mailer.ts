import { Inject, Injectable } from '@nestjs/common';
import { ENV } from '../../../../core/config/config.module.js';
import type { Env } from '../../../../core/config/env.js';
import { emailTexts, escapeHtml } from '../../../../core/i18n/emails.js';
import type { Locale } from '../../../../core/i18n/locale.js';
import { MailSender } from '../../../../core/mail/mail-sender.js';

export interface CredentialsRecipient {
  email: string;
  identifier: string;
  displayName: string;
  locale: Locale;
}

/**
 * E-mail des accès d'un compte (décision n° 61) : identifiant, mot de passe provisoire et lien de
 * connexion du back-office. Envoyé directement par SMTP, comme le code de connexion (décision n° 48) :
 * le mot de passe ne doit pas attendre en clair dans une tâche BullMQ.
 */
@Injectable()
export class CredentialsMailer {
  constructor(
    @Inject(MailSender) private readonly mail: MailSender,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async send(recipient: CredentialsRecipient, password: string): Promise<void> {
    const loginUrl = new URL('/login', this.env.BACKOFFICE_URL).toString();
    const t = emailTexts('accessCredentials', recipient.locale, { name: recipient.displayName });
    const h = emailTexts('accessCredentials', recipient.locale, {
      name: escapeHtml(recipient.displayName),
    });
    const dir = recipient.locale === 'ar' ? 'rtl' : 'ltr';
    const mono = `font-family:'JetBrains Mono',Consolas,monospace;font-size:17px;font-weight:600`;
    await this.mail.send({
      to: recipient.email,
      subject: t.subject!,
      text: [
        t.greeting,
        '',
        t.intro,
        '',
        `${t.identifier} : ${recipient.identifier}`,
        `${t.password} : ${password}`,
        `${t.link} : ${loginUrl}`,
        '',
        t.change,
        '',
        t.warning,
        '',
        t.signature,
      ].join('\n'),
      html:
        `<div dir="${dir}" style="font-family:Inter,Arial,sans-serif;font-size:15px;color:#1f2937">` +
        `<p>${h.greeting}</p><p>${h.intro}</p>` +
        `<p>${h.identifier}<br><span style="${mono}" dir="ltr">${escapeHtml(recipient.identifier)}</span></p>` +
        `<p>${h.password}<br><span style="${mono};color:#EA580C;letter-spacing:1px" dir="ltr">${escapeHtml(password)}</span></p>` +
        `<p><a href="${escapeHtml(loginUrl)}" style="display:inline-block;background:#EA580C;color:#ffffff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">${h.link}</a></p>` +
        `<p>${h.change}</p><p style="color:#6b7280">${h.warning}</p><p>${h.signature}</p></div>`,
    });
  }
}
