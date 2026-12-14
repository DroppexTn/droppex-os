import { describe, expect, it } from 'vitest';
import { audienceAllowed, parseClientApp } from './client-apps.js';

describe('Décision n° 52 back-office réservé au personnel', () => {
  it('lit l’application dans l’en-tête ; toute autre valeur vaut le portail', () => {
    expect(parseClientApp('backoffice')).toBe('backoffice');
    expect(parseClientApp('mobile')).toBe('mobile');
    expect(parseClientApp(undefined)).toBe('web');
    expect(parseClientApp('BACKOFFICE')).toBe('web');
    expect(parseClientApp(['backoffice'])).toBe('web');
  });

  it('le back-office n’admet que STAFF ; les autres applications ne filtrent pas', () => {
    expect(audienceAllowed('backoffice', 'STAFF')).toBe(true);
    for (const audience of ['DRIVER', 'MERCHANT', 'OFFICE']) {
      expect(audienceAllowed('backoffice', audience)).toBe(false);
      expect(audienceAllowed('web', audience)).toBe(true);
      expect(audienceAllowed('mobile', audience)).toBe(true);
    }
  });
});
