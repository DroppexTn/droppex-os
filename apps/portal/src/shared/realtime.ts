import { io } from 'socket.io-client';
import { API_URL } from './config';

/**
 * Connexion temps réel (DAT §9). Ouverte après la connexion de l'utilisateur
 * (`realtime.connect()`), jamais au chargement : le serveur refuse tout client non identifié.
 * Un message ne contient qu'un identifiant, un état et une version : recharger le détail par l'API,
 * et tout recharger à la reconnexion (un message manqué n'est jamais un problème).
 */
export const realtime = io(API_URL, {
  transports: ['websocket'],
  autoConnect: false,
});
