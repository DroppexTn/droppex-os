import { io } from 'socket.io-client';
import { API_URL } from './config';

/**
 * Connexion temps réel (DAT §9 et §14) : STOP LIVRAISON, COD ou adresse modifiés, nouveau Pick-up.
 * Ouverte après la connexion du livreur (`realtime.connect()`), jamais au démarrage.
 * Chaque message est revérifié à la synchronisation : un message manqué n'est jamais un problème.
 */
export const realtime = io(API_URL, {
  transports: ['websocket'],
  autoConnect: false,
});
