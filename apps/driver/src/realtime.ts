import Constants from 'expo-constants';
import { io } from 'socket.io-client';

/**
 * Adresse de l'API : EXPO_PUBLIC_API_URL, sinon la machine qui sert Metro, port 3000
 * (`localhost` sur un émulateur désigne l'émulateur lui-même).
 */
function apiUrl(): string {
  if (process.env.EXPO_PUBLIC_API_URL) return process.env.EXPO_PUBLIC_API_URL;
  const host = Constants.expoConfig?.hostUri?.split(':')[0] ?? 'localhost';
  return `http://${host}:3000`;
}

/**
 * Connexion temps réel (DAT §9 et §14) : STOP LIVRAISON, COD ou adresse modifiés, nouveau Pick-up.
 * Ouverte après la connexion du livreur (`realtime.connect()`), jamais au démarrage.
 * Chaque message est revérifié à la synchronisation : un message manqué n'est jamais un problème.
 */
export const realtime = io(apiUrl(), {
  transports: ['websocket'],
  autoConnect: false,
});
