import type { Me } from '@droppex/api-client';
import {
  BellIcon,
  LayoutDashboardIcon,
  type LucideIcon,
  PackageIcon,
  PackagePlusIcon,
  StoreIcon,
  UserRoundIcon,
  UsersRoundIcon,
} from 'lucide-react';
import { FEATURES, hasLevel } from '@/shared/permissions/permissions';

export interface NavItem {
  to: string;
  /** Clé de traduction dans l'espace `nav` */
  label: string;
  icon: LucideIcon;
  end?: boolean;
  /** Droit demandé pour voir l'écran (DAT §10) ; sans droit, l'entrée est cachée */
  feature?: string;
  /** Niveau demandé (Lecture par défaut) : « Créer colis » exige Édition (DS-04 §3.1 ligne 3) */
  level?: 'READ' | 'WRITE';
  /** Fonction de l'offre Pro Sender : chez Dropship Lite, visible mais verrouillée 🔒 PRO (DS-03 §1.1) */
  pro?: boolean;
}

/** Entrée du menu telle qu'elle s'affiche pour la personne connectée */
export interface VisibleNavItem extends NavItem {
  locked: boolean;
}

export interface NavGroup {
  /** Clé de traduction du titre du groupe, sans titre pour le premier */
  label?: string;
  items: NavItem[];
}

export interface VisibleNavGroup {
  label?: string;
  items: VisibleNavItem[];
}

/**
 * Menu du portail (guide UI/UX §5.1). Les 10 menus de DS-03 §2 (puis ceux de DS-04 et DS-05)
 * viendront ici avec leurs modules (DAT §18), gardés par les droits et l'offre. « Mon compte »
 * reste dans le menu utilisateur.
 */
export const NAVIGATION: NavGroup[] = [
  {
    items: [
      { to: '/', label: 'home', icon: LayoutDashboardIcon, end: true },
      // DS-03 §2 et §4 : création d'un colis (brouillon EXCR), avec `parcels` Édition
      {
        to: '/parcels/new',
        label: 'parcelCreate',
        icon: PackagePlusIcon,
        feature: FEATURES.parcels,
        level: 'WRITE',
      },
      // DS-03 §2 et §5 : gestion des colis du compte (liste, fiche, frise)
      { to: '/parcels', label: 'parcels', icon: PackageIcon, feature: FEATURES.parcels },
      // DS-04 §10 : boutiques (sous-comptes) du compte Pro Sender, décision n° 104
      { to: '/shops', label: 'shops', icon: StoreIcon, feature: FEATURES.shops, pro: true },
      // DS-04 §3 : équipe du compte Pro Sender, gérée par le gérant (décision n° 106)
      { to: '/team', label: 'team', icon: UsersRoundIcon, feature: FEATURES.team, pro: true },
    ],
  },
];

/**
 * Écrans joignables depuis l'en-tête (menu utilisateur, cloche) et non depuis le menu latéral ;
 * la palette de recherche les propose aussi.
 */
export const HEADER_SCREENS: NavItem[] = [
  { to: '/account', label: 'account', icon: UserRoundIcon },
  { to: '/notifications', label: 'notifications.label', icon: BellIcon },
];

/**
 * Groupes du menu pour la personne connectée (DAT §10, §13) : une entrée sans droit demandé est
 * toujours là ; une entrée gardée par un droit s'affiche si le droit est détenu (Lecture au moins),
 * ou verrouillée 🔒 PRO quand c'est une fonction Pro Sender et que le compte est en Dropship Lite
 * (DS-03 §1.1) ; sinon elle est cachée. Le serveur reste seul juge.
 */
export function allowedNavigation(me: Me): VisibleNavGroup[] {
  return NAVIGATION.map((group) => ({
    ...group,
    items: group.items.flatMap((item): VisibleNavItem[] => {
      if (!item.feature || hasLevel(me.permissions, item.feature, item.level ?? 'READ')) {
        return [{ ...item, locked: false }];
      }
      if (item.pro && me.account?.offer === 'LITE') return [{ ...item, locked: true }];
      return [];
    }),
  })).filter((group) => group.items.length > 0);
}

/** Écrans proposés par la palette de recherche : ceux du menu, puis ceux de l'en-tête. */
export function paletteGroups(me: Me): VisibleNavGroup[] {
  return [
    ...allowedNavigation(me),
    { items: HEADER_SCREENS.map((item) => ({ ...item, locked: false })) },
  ];
}
