import { describe, expect, it, vi } from 'vitest';
import type { MailMessage, MailSender } from '../../../core/mail/mail-sender.js';
import { EmailMfaChannel, MfaChannels, type MfaRecipient } from './mfa-channels.js';

function channel() {
  const sent: MailMessage[] = [];
  const mail = { send: vi.fn((m: MailMessage) => Promise.resolve(void sent.push(m))) };
  return { email: new EmailMfaChannel(mail as unknown as MailSender), sent };
}

const recipient: MfaRecipient = {
  email: 'admin@droppex.com',
  phone: null,
  displayName: 'Ali <b>',
  locale: 'fr',
};

describe('décision n° 48 : canal e-mail du code de connexion', () => {
  it('masque l’adresse montrée à l’écran', () => {
    const { email } = channel();
    expect(email.mask('admin@droppex.com')).toBe('a***n@droppex.com');
    expect(email.mask('ab@droppex.com')).toBe('a***@droppex.com');
    expect(email.mask('a@droppex.com')).toBe('a***@droppex.com');
  });

  it('écrit le code, la durée en minutes, et échappe le nom dans la version HTML', async () => {
    const { email, sent } = channel();
    await email.send(recipient, '012345', 600);
    const [message] = sent;
    expect(message).toMatchObject({
      to: 'admin@droppex.com',
      subject: 'Votre code de connexion à Droppex',
    });
    expect(message!.text).toMatch(/^012345$/m);
    expect(message!.text).toContain('valable 10 minutes');
    expect(message!.html).toContain('Ali &lt;b&gt;');
    expect(message!.html).not.toContain('<b>');
    // Gabarit commun : logo joint et appelé par `cid:`
    expect(message!.html).toContain('src="cid:droppex-logo"');
    expect(message!.attachments?.map((a) => a.cid)).toContain('droppex-logo');
  });

  it('suit la langue de l’utilisateur, arabe de droite à gauche', async () => {
    const { email, sent } = channel();
    await email.send({ ...recipient, locale: 'ar' }, '012345', 600);
    expect(sent[0]!.html).toContain('dir="rtl"');
    expect(sent[0]!.subject).toBe('رمز الدخول إلى Droppex');
  });

  it('aucun canal pour un compte sans e-mail (le SMS viendra plus tard)', () => {
    const channels = new MfaChannels(channel().email);
    expect(channels.pick({ ...recipient, email: null, phone: '+21620000000' })).toBeNull();
    expect(channels.pick(recipient)?.kind).toBe('email');
    expect(channels.byKind('sms')).toBeNull();
  });
});
