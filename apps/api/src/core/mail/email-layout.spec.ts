import { describe, expect, it } from 'vitest';
import { DROPPEX_CONTACT, renderEmail, type EmailContent } from './email-layout.js';

const content: EmailContent = {
  locale: 'fr',
  subject: 'Sujet <i>',
  title: 'Titre & co',
  preheader: 'Aperçu',
  blocks: [
    { kind: 'paragraph', text: 'Bonjour Ali <b>,' },
    { kind: 'code', value: '012345' },
    { kind: 'field', label: 'Identifiant', value: 'ali@droppex.com' },
    { kind: 'field', label: 'Mot de passe provisoire', value: 'a"b<c', accent: true },
    { kind: 'button', label: 'Se connecter', url: 'https://bo.droppex.test/login?a=1&b="2"' },
    { kind: 'notice', text: 'Ne communiquez rien.' },
  ],
};

describe('gabarit des e-mails', () => {
  it('échappe tous les textes reçus dans la version HTML', () => {
    const { html } = renderEmail(content);
    expect(html).toContain('Bonjour Ali &lt;b&gt;,');
    expect(html).not.toContain('<b>');
    expect(html).toContain('<title>Sujet &lt;i&gt;</title>');
    expect(html).toContain('Titre &amp; co');
    expect(html).toContain('a&quot;b&lt;c');
    expect(html).toContain('href="https://bo.droppex.test/login?a=1&amp;b=&quot;2&quot;"');
  });

  it('porte la langue, le sens d’écriture et l’aperçu', () => {
    const { html } = renderEmail(content);
    expect(html).toContain('<html lang="fr" dir="ltr"');
    expect(html).toContain('Aperçu');
    const arabic = renderEmail({ ...content, locale: 'ar' }).html;
    expect(arabic).toContain('<html lang="ar" dir="rtl"');
    // Numéro de téléphone toujours de gauche à droite
    expect(arabic).toContain(
      `<span dir="ltr" style="unicode-bidi:isolate">${DROPPEX_CONTACT.phone}</span>`,
    );
  });

  it('signe avec le logo, le prix, l’adresse et le téléphone de Droppex', () => {
    const { html, text, attachments } = renderEmail(content);
    expect(html).toContain('src="cid:droppex-logo"');
    expect(html).toContain('src="cid:droppex-award"');
    expect(html).toContain('Droppex – Sousse, Tunisie');
    expect(html).toContain(`href="tel:${DROPPEX_CONTACT.phoneHref}"`);
    expect(text).toContain(`Tél. : ${DROPPEX_CONTACT.phone}`);
    expect(attachments.map((a) => a.cid)).toEqual(['droppex-logo', 'droppex-award']);
    for (const attachment of attachments) {
      expect(attachment.contentType).toBe('image/png');
      // Signature PNG : l'image est bien lue depuis `apps/api/assets/email`
      expect(attachment.content.subarray(1, 4).toString()).toBe('PNG');
    }
  });

  it('écrit une version texte lisible : code seul sur sa ligne, champs groupés, lien en clair', () => {
    const { text } = renderEmail(content);
    expect(text).toMatch(/^012345$/m);
    expect(text).toContain('Identifiant : ali@droppex.com\nMot de passe provisoire : a"b<c');
    expect(text).toContain('Se connecter : https://bo.droppex.test/login?a=1&b="2"');
    expect(text).toContain('L’équipe Droppex');
    expect(text).not.toMatch(/\n{3,}/);
  });

  it('traduit la signature', () => {
    expect(renderEmail({ ...content, locale: 'en' }).text).toContain('The Droppex team');
  });
});
