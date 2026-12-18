import { BellIcon, LayoutDashboardIcon, type LucideIcon, UserRoundIcon } from 'lucide-react';

export interface NavItem {
  to: string;
  /** Clé de traduction dans l'espace `nav` */
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

export interface NavGroup {
  /** Clé de traduction du titre du groupe, sans titre pour le premier */
  label?: string;
  items: NavItem[];
}

/**
 * Menu du portail (guide UI/UX §5.1). Une seule entrée tant que les modules des clients ne sont
 * pas livrés (DAT §18) ; les 10 menus de DS-03 §2 (puis ceux de DS-04 et DS-05) viendront ici,
 * gardés par les droits et l'offre. « Mon compte » reste dans le menu utilisateur.
 */
export const NAVIGATION: NavGroup[] = [
  { items: [{ to: '/', label: 'home', icon: LayoutDashboardIcon, end: true }] },
];

/**
 * Écrans joignables depuis l'en-tête (menu utilisateur, cloche) et non depuis le menu latéral ;
 * la palette de recherche les propose aussi, pour qu'elle serve à quelque chose tant que le menu
 * n'a qu'une entrée.
 */
export const HEADER_SCREENS: NavItem[] = [
  { to: '/account', label: 'account', icon: UserRoundIcon },
  { to: '/notifications', label: 'notifications.label', icon: BellIcon },
];

/** Groupes du menu ; filtrés par les droits et l'offre dès qu'une entrée le demandera (DAT §10, §13). */
export function allowedNavigation(): NavGroup[] {
  return NAVIGATION.filter((group) => group.items.length > 0);
}

/** Écrans proposés par la palette de recherche : ceux du menu, puis ceux de l'en-tête. */
export function paletteGroups(): NavGroup[] {
  return [...allowedNavigation(), { items: HEADER_SCREENS }];
}
