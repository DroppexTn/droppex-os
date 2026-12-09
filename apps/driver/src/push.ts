import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { i18n } from './i18n';

/** Canal prioritaire : même nom que URGENT_CHANNEL côté API (apps/api/src/core/push/push-sender.ts). */
export const URGENT_CHANNEL = 'urgent';

/**
 * Prépare les notifications FCM (DAT §9, §14) et renvoie le jeton FCM du téléphone, ou `null`
 * si le livreur refuse les notifications (ou sur un simulateur iOS, qui n'a pas de jeton). À appeler après la connexion du livreur ;
 * le jeton sera alors envoyé à l'API (module `notifications`, pas encore construit).
 * Ne marche pas dans Expo Go : il faut un build de développement (`pnpm --filter @droppex/driver android:run`).
 */
export async function registerForPush(): Promise<string | null> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(URGENT_CHANNEL, {
      // Nom affiché dans les réglages Android, dans la langue choisie (décision n° 45)
      name: i18n.t('notifications.urgentChannel'),
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 400, 200, 400],
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
  }
  if (!Device.isDevice && Platform.OS === 'ios') return null;

  const current = await Notifications.getPermissionsAsync();
  const permission = current.granted ? current : await Notifications.requestPermissionsAsync();
  if (!permission.granted) return null;

  const { data } = await Notifications.getDevicePushTokenAsync();
  return typeof data === 'string' ? data : null;
}
