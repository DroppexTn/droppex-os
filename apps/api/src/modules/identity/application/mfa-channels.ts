import { Inject, Injectable } from '@nestjs/common';
import type { MfaChannelKind } from '../../../core/auth/token.service.js';
import { emailTexts, escapeHtml } from '../../../core/i18n/emails.js';
import type { Locale } from '../../../core/i18n/locale.js';
import { MailSender } from '../../../core/mail/mail-sender.js';

/** Ce qu'un canal doit savoir du destinataire. */
export interface MfaRecipient {
  email: string | null;
  phone: string | null;
  displayName: string;
  locale: Locale;
}

/**
 * Canal d'envoi du code de connexion (décision n° 48) : e-mail aujourd'hui. Pour le SMS, écrire
 * `SmsMfaChannel` et l'ajouter à `MfaChannels` : les routes et les réponses ne changent pas.
 */
export interface MfaCodeChannel {
  readonly kind: MfaChannelKind;
  /** Adresse ou numéro du destinataire ; `null` s'il n'en a pas. */
  destinationOf(recipient: MfaRecipient): string | null;
  /** Destination masquée, montrée à l'écran (`a***n@droppex.com`). */
  mask(destination: string): string;
  send(recipient: MfaRecipient, code: string, validitySeconds: number): Promise<void>;
}

@Injectable()
export class EmailMfaChannel implements MfaCodeChannel {
  readonly kind = 'email' as const;

  constructor(@Inject(MailSender) private readonly mail: MailSender) {}

  destinationOf(recipient: MfaRecipient): string | null {
    return recipient.email;
  }

  mask(destination: string): string {
    const at = destination.lastIndexOf('@');
    const local = destination.slice(0, at);
    const shown = local.length <= 2 ? `${local.slice(0, 1)}***` : `${local[0]}***${local.at(-1)}`;
    return `${shown}${destination.slice(at)}`;
  }

  async send(recipient: MfaRecipient, code: string, validitySeconds: number): Promise<void> {
    const to = this.destinationOf(recipient);
    if (!to) throw new Error('Destinataire sans adresse e-mail');
    const values = { name: recipient.displayName, minutes: Math.floor(validitySeconds / 60) };
    const t = emailTexts('mfaCode', recipient.locale, values);
    const h = emailTexts('mfaCode', recipient.locale, {
      ...values,
      name: escapeHtml(recipient.displayName),
    });
    const dir = recipient.locale === 'ar' ? 'rtl' : 'ltr';
    await this.mail.send({
      to,
      subject: t.subject!,
      text: [
        t.greeting,
        '',
        t.intro,
        '',
        code,
        '',
        t.validity,
        '',
        t.warning,
        '',
        t.signature,
      ].join('\n'),
      html:
        `<div dir="${dir}" style="font-family:Inter,Arial,sans-serif;font-size:15px;color:#1f2937">` +
        `<p>${h.greeting}</p><p>${h.intro}</p>` +
        `<p style="font-family:'JetBrains Mono',Consolas,monospace;font-size:28px;font-weight:600;letter-spacing:6px;color:#EF6824" dir="ltr">${code}</p>` +
        `<p>${h.validity}</p><p style="color:#6b7280">${h.warning}</p><p>${h.signature}</p></div>`,
    });
  }
}

/** Choix du canal : l'e-mail seul pour l'instant (le SMS attend l'API du fournisseur). */
@Injectable()
export class MfaChannels {
  constructor(@Inject(EmailMfaChannel) private readonly email: EmailMfaChannel) {}

  /** Canal à utiliser pour ce destinataire, ou `null` s'il n'a aucune destination possible. */
  pick(recipient: MfaRecipient): MfaCodeChannel | null {
    return this.email.destinationOf(recipient) ? this.email : null;
  }

  byKind(kind: MfaChannelKind): MfaCodeChannel | null {
    return kind === 'email' ? this.email : null;
  }
}
