import type { PermissionLevel } from '@droppex/api-client';
import { useMe } from '../auth/use-me';
import { hasLevel } from './permissions';

/**
 * Le droit détenu permet-il l'action ? Sert à cacher ou verrouiller l'interface ; le serveur
 * reste seul juge (règle d'or n° 6).
 */
export function useCan(feature: string, level: PermissionLevel): boolean {
  const me = useMe();
  return hasLevel(me.permissions, feature, level);
}
