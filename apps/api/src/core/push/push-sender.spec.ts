import { describe, expect, it } from 'vitest';
import { type FcmMessaging, PushSender } from './push-sender.js';

const urgent = {
  title: 'STOP LIVRAISON',
  body: 'Un colis de votre tournée est annulé',
  data: { type: 'shipments.parcel.cancelled', id: 'S4568765437', version: 3 },
};

function fakeMessaging(result: () => Promise<string>) {
  const sent: unknown[] = [];
  const messaging: FcmMessaging = { send: async (message) => (sent.push(message), result()) };
  return { messaging, sent };
}

describe('PushSender', () => {
  it('envoie une notification prioritaire sur le canal urgent, données en texte', async () => {
    const { messaging, sent } = fakeMessaging(async () => 'projects/x/messages/1');
    await expect(new PushSender(messaging).send('jeton', urgent)).resolves.toBe('sent');
    expect(sent).toEqual([
      {
        token: 'jeton',
        notification: { title: 'STOP LIVRAISON', body: 'Un colis de votre tournée est annulé' },
        data: { type: 'shipments.parcel.cancelled', id: 'S4568765437', version: '3' },
        android: { priority: 'high', notification: { channelId: 'urgent' } },
      },
    ]);
  });

  it('signale un jeton qui n’est plus valide', async () => {
    for (const code of [
      'messaging/registration-token-not-registered',
      'messaging/invalid-registration-token',
    ]) {
      const { messaging } = fakeMessaging(() =>
        Promise.reject(Object.assign(new Error('x'), { code })),
      );
      await expect(new PushSender(messaging).send('jeton', urgent)).resolves.toBe('invalid-token');
    }
  });

  it('signale un jeton mal formé (réponse réelle de Firebase)', async () => {
    const error = Object.assign(
      new Error('The registration token is not a valid FCM registration token'),
      {
        code: 'messaging/invalid-argument',
      },
    );
    const { messaging } = fakeMessaging(() => Promise.reject(error));
    await expect(new PushSender(messaging).send('jeton', urgent)).resolves.toBe('invalid-token');
  });

  it('laisse remonter un message refusé pour une autre raison', async () => {
    const error = Object.assign(new Error('Invalid data payload key: from'), {
      code: 'messaging/invalid-argument',
    });
    const { messaging } = fakeMessaging(() => Promise.reject(error));
    await expect(new PushSender(messaging).send('jeton', urgent)).rejects.toThrow();
  });

  it('laisse remonter les autres erreurs', async () => {
    const { messaging } = fakeMessaging(() =>
      Promise.reject(Object.assign(new Error('x'), { code: 'messaging/internal-error' })),
    );
    await expect(new PushSender(messaging).send('jeton', urgent)).rejects.toThrow();
  });

  it('sans identifiants Firebase : désactivé, sans erreur', async () => {
    await expect(new PushSender(null).send('jeton', urgent)).resolves.toBe('disabled');
  });
});
