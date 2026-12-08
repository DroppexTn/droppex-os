import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Message } from 'firebase-admin/messaging';

/** Partie de Firebase Messaging utilisée ici (remplaçable dans les tests). */
export interface FcmMessaging {
  send(message: Message): Promise<string>;
}

/** `null` quand GOOGLE_APPLICATION_CREDENTIALS n'est pas défini. */
export const FCM_MESSAGING = Symbol('FCM_MESSAGING');

/** Canal Android prioritaire, créé par l'application Livreur (apps/driver/src/push.ts). */
export const URGENT_CHANNEL = 'urgent';

export interface PushNotification {
  /** Texte affiché : jamais de donnée personnelle (nom, téléphone, adresse) */
  title: string;
  body: string;
  /** Message court, comme en temps réel (DAT §9) : l'application revérifie à la synchronisation */
  data: { type: string; id: string; version: number };
}

export type PushResult = 'sent' | 'invalid-token' | 'disabled';

const INVALID_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
]);

/**
 * Notifications FCM prioritaires vers le téléphone du livreur, quand l'application est fermée (DAT §9, §14) :
 * STOP LIVRAISON, COD modifié, nouveau Pick-up. Utilisable depuis l'API et le worker.
 */
@Injectable()
export class PushSender {
  private readonly logger = new Logger(PushSender.name);

  constructor(@Inject(FCM_MESSAGING) private readonly messaging: FcmMessaging | null) {}

  /** `invalid-token` : le jeton est à supprimer. Les autres erreurs remontent (nouvelle tentative par BullMQ). */
  async send(token: string, notification: PushNotification): Promise<PushResult> {
    if (!this.messaging) return 'disabled';
    const { title, body, data } = notification;
    try {
      await this.messaging.send({
        token,
        notification: { title, body },
        data: { type: data.type, id: data.id, version: String(data.version) },
        android: { priority: 'high', notification: { channelId: URGENT_CHANNEL } },
      });
      return 'sent';
    } catch (error) {
      const { code, message } = error as { code?: string; message?: string };
      if (code && INVALID_TOKEN_CODES.has(code)) return 'invalid-token';
      // Jeton mal formé : Firebase répond invalid-argument (même code qu'un message mal construit)
      if (code === 'messaging/invalid-argument' && /registration token/i.test(message ?? ''))
        return 'invalid-token';
      this.logger.warn(`Envoi FCM en échec (${code ?? 'inconnu'})`);
      throw error;
    }
  }
}
