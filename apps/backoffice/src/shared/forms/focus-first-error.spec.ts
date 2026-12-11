import { afterEach, describe, expect, it, vi } from 'vitest';
import { focusFirstError } from './focus-first-error';

function mount(html: string): HTMLFormElement {
  const form = document.createElement('form');
  form.innerHTML = html;
  document.body.append(form);
  return form;
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('Guide UI/UX §6.8 : aller au premier champ en erreur', () => {
  it('prend le premier champ en erreur dans l’ordre de la page, défile puis donne le focus', async () => {
    const form = mount(`
      <input id="name" />
      <input id="email" aria-invalid="true" />
      <input id="phone" aria-invalid="true" />
    `);
    const email = form.querySelector<HTMLInputElement>('#email')!;
    const scroll = vi.spyOn(email, 'scrollIntoView');
    focusFirstError(form);
    await vi.waitFor(() => expect(email).toHaveFocus());
    expect(scroll).toHaveBeenCalledWith(expect.objectContaining({ block: 'center' }));
  });

  it('un groupe en erreur (rôles, périmètre) donne le focus à son premier contrôle', async () => {
    const form = mount(`
      <ul data-invalid="true"><li><button type="button" id="role">Finance</button></li></ul>
      <input aria-invalid="true" />
    `);
    focusFirstError(form);
    await vi.waitFor(() => expect(form.querySelector('#role')).toHaveFocus());
  });

  it('attend le rendu des erreurs du serveur avant de se rabattre sur l’alerte générale', async () => {
    const form = mount(`<div role="alert" tabindex="0" id="alert"></div><input id="phone" />`);
    focusFirstError(form);
    // Le champ passe en erreur quelques images plus tard (fin de l'envoi)
    requestAnimationFrame(() => form.querySelector('#phone')!.setAttribute('aria-invalid', 'true'));
    await vi.waitFor(() => expect(form.querySelector('#phone')).toHaveFocus());
  });

  it('sans champ en erreur : l’alerte générale', async () => {
    const form = mount(`<input /><div role="alert" tabindex="-1"><button>Recharger</button></div>`);
    focusFirstError(form);
    await vi.waitFor(() => expect(form.querySelector('button')).toHaveFocus(), { timeout: 2000 });
  });
});
