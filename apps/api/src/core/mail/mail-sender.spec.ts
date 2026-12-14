import { describe, expect, it, vi } from 'vitest';
import { MailSender, type MailTransport } from './mail-sender.js';

const message = {
  to: 'a@droppex.test',
  subject: 'Sujet',
  text: 'Texte',
  html: '<p>Texte</p>',
  attachments: [
    { filename: 'logo.png', content: Buffer.from('x'), contentType: 'image/png', cid: 'logo' },
  ],
};

describe('MailSender', () => {
  it('envoie avec l’expéditeur configuré', async () => {
    const transport: MailTransport = { sendMail: vi.fn().mockResolvedValue({}) };
    await new MailSender(transport, 'Droppex <no-reply@droppex.com>').send(message);
    expect(transport.sendMail).toHaveBeenCalledWith({
      ...message,
      from: 'Droppex <no-reply@droppex.com>',
    });
  });

  it('fait remonter un échec SMTP', async () => {
    const transport: MailTransport = {
      sendMail: vi
        .fn()
        .mockRejectedValue(Object.assign(new Error('refus'), { code: 'ECONNECTION' })),
    };
    await expect(new MailSender(transport, 'x <x@x.test>').send(message)).rejects.toThrow('refus');
  });
});
