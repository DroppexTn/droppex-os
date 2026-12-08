import Constants from 'expo-constants';

/**
 * Adresse de l'API : EXPO_PUBLIC_API_URL (fichier apps/driver/.env, voir .env.example), sinon la machine
 * qui sert Metro, port 3000 (`localhost` sur un émulateur désigne l'émulateur lui-même).
 */
function resolveApiUrl(): string {
  if (process.env.EXPO_PUBLIC_API_URL) return process.env.EXPO_PUBLIC_API_URL;
  const host = Constants.expoConfig?.hostUri?.split(':')[0] ?? 'localhost';
  return `http://${host}:3000`;
}

export const API_URL = resolveApiUrl();
