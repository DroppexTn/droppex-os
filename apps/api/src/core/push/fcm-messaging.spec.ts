import { describe, expect, it } from 'vitest';
import { createFcmMessaging } from './fcm-messaging.js';

describe('createFcmMessaging', () => {
  it('renvoie null sans GOOGLE_APPLICATION_CREDENTIALS', () => {
    expect(createFcmMessaging(undefined)).toBeNull();
  });

  it('refuse un fichier de clé introuvable, sans afficher son contenu', () => {
    expect(() => createFcmMessaging('C:/introuvable/firebase.json')).toThrow(
      /GOOGLE_APPLICATION_CREDENTIALS/,
    );
  });
});
