import { Inject, Injectable } from '@nestjs/common';
import { ENV } from '../../../../core/config/config.module.js';
import type { Env } from '../../../../core/config/env.js';
import { emailTexts } from '../../../../core/i18n/emails.js';
import type { Locale } from '../../../../core/i18n/locale.js';
import { renderEmail } from '../../../../core/mail/email-layout.js';
import { MailSender } from '../../../../core/mail/mail-sender.js';

export interface CredentialsRecipient {
  email: string;
  identifier: string;
  displayName: string;
  locale: Locale;
  /** Le personnel se connecte au back-office, les marchands au portail (décisions n° 52 et 70) */
  audience: 'STAFF' | 'DRIVER' | 'MERCHANT' | 'OFFICE';
}

/**
 * E-mail des accès d'un compte (décisions n° 61 et 70) : identifiant, mot de passe provisoire et lien
 * de connexion du back-office (personnel) ou du portail (marchands, Offices). Envoyé directement par
 * SMTP, comme le code de connexion (décision n° 48) : le mot de passe ne doit pas attendre en clair
 * dans une tâche BullMQ.
 */
@Injectable()
export class CredentialsMailer {
  constructor(
    @Inject(MailSender) private readonly mail: MailSender,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async send(recipient: CredentialsRecipient, password: string): Promise<void> {
    const site =
      recipient.audience === 'MERCHANT' || recipient.audience === 'OFFICE'
        ? this.env.PORTAL_URL
        : this.env.BACKOFFICE_URL;
    const loginUrl = new URL('/login', site).toString();
    const t = emailTexts('accessCredentials', recipient.locale, { name: recipient.displayName });
    const email = renderEmail({
      locale: recipient.locale,
      subject: t.subject!,
      title: t.title!,
      preheader: t.intro!,
      blocks: [
        { kind: 'paragraph', text: t.greeting! },
        { kind: 'paragraph', text: t.intro! },
        { kind: 'field', label: t.identifier!, value: recipient.identifier },
        { kind: 'field', label: t.password!, value: password, accent: true },
        { kind: 'button', label: t.link!, url: loginUrl },
        { kind: 'paragraph', text: t.change! },
        { kind: 'notice', text: t.warning! },
      ],
    });
    await this.mail.send({ to: recipient.email, subject: t.subject!, ...email });
  }
}
