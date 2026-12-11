import { Inject, Injectable, Logger } from '@nestjs/common';

/** Pièce jointe ; avec `cid`, image affichée dans le HTML par `src="cid:…"` (logo, `email-layout.ts`). */
export interface MailAttachment {
  filename: string;
  content: Buffer;
  contentType: string;
  cid?: string;
}

/** Message prêt à partir. */
export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
  attachments?: MailAttachment[];
}

/** Partie du transport SMTP utilisée ici (remplaçable dans les tests). */
export interface MailTransport {
  sendMail(message: MailMessage & { from: string }): Promise<unknown>;
}

/** Transport SMTP (nodemailer), créé depuis `SMTP_URL`. */
export const MAIL_TRANSPORT = Symbol('MAIL_TRANSPORT');
/** Expéditeur (`MAIL_FROM`). */
export const MAIL_FROM = Symbol('MAIL_FROM');

/**
 * Envoi direct d'e-mails par SMTP, pendant la requête. Sert aux codes de connexion (décision n° 48),
 * qui ne doivent jamais attendre dans une file ni s'y trouver en clair. Les autres e-mails passeront
 * par la file `notifications` (DAT §9) quand le module existera.
 */
@Injectable()
export class MailSender {
  private readonly logger = new Logger(MailSender.name);

  constructor(
    @Inject(MAIL_TRANSPORT) private readonly transport: MailTransport,
    @Inject(MAIL_FROM) private readonly from: string,
  ) {}

  /** Lève une erreur si le serveur SMTP refuse ou ne répond pas. Ni adresse ni contenu dans le journal. */
  async send(message: MailMessage): Promise<void> {
    try {
      await this.transport.sendMail({ ...message, from: this.from });
    } catch (error) {
      const { code } = error as { code?: string };
      this.logger.warn(`Envoi d'e-mail en échec (${code ?? 'inconnu'})`);
      throw error;
    }
  }
}
