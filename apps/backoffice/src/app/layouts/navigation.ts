import type { Me, PermissionLevel } from '@droppex/api-client';
import {
  Building2Icon,
  LayoutDashboardIcon,
  MapIcon,
  RouteIcon,
  ShieldCheckIcon,
  StoreIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react';
import { FEATURES, hasLevel } from '@/shared/permissions/permissions';

export interface NavItem {
  to: string;
  /** Clé de traduction dans l'espace `nav` */
  label: string;
  icon: LucideIcon;
  /** Droit minimal : l'entrée disparaît du menu si le droit est Masqué (DAT §10) */
  requires?: { feature: string; level: PermissionLevel };
  end?: boolean;
}

export interface NavGroup {
  /** Clé de traduction du titre du groupe, sans titre pour le premier */
  label?: string;
  items: NavItem[];
}

/** Menu du back-office ; il grandira module par module (DAT §13, §18). */
export const NAVIGATION: NavGroup[] = [
  { items: [{ to: '/', label: 'home', icon: LayoutDashboardIcon, end: true }] },
  {
    label: 'groups.commercial',
    items: [
      {
        to: '/accounts',
        label: 'accounts',
        icon: StoreIcon,
        requires: { feature: FEATURES.accounts, level: 'READ' },
      },
    ],
  },
  {
    label: 'groups.access',
    items: [
      {
        to: '/admin/users',
        label: 'users',
        icon: UsersIcon,
        requires: { feature: FEATURES.access, level: 'READ' },
      },
      {
        to: '/admin/roles',
        label: 'roles',
        icon: ShieldCheckIcon,
        requires: { feature: FEATURES.access, level: 'READ' },
      },
    ],
  },
  {
    label: 'groups.referential',
    items: [
      { to: '/geo/governorates', label: 'governorates', icon: MapIcon },
      { to: '/geo/branches', label: 'branches', icon: Building2Icon },
      {
        to: '/circuits',
        label: 'circuits',
        icon: RouteIcon,
        requires: { feature: FEATURES.circuits, level: 'READ' },
      },
    ],
  },
];

/** Groupes du menu limités aux droits du compte (DAT §10 : « Masqué » disparaît). */
export function allowedNavigation(permissions: Me['permissions']): NavGroup[] {
  return NAVIGATION.map((group) => ({
    ...group,
    items: group.items.filter(
      (item) => !item.requires || hasLevel(permissions, item.requires.feature, item.requires.level),
    ),
  })).filter((group) => group.items.length > 0);
}
