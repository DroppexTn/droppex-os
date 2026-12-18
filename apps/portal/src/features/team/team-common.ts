import {
  getTeamGetQueryKey,
  getTeamListQueryKey,
  type SubAccount,
  type TeamMember,
  type TeamRole,
} from '@droppex/api-client';
import type { QueryClient } from '@tanstack/react-query';
import type { i18n as I18n, TFunction } from 'i18next';
import {
  CalculatorIcon,
  HeadsetIcon,
  LifeBuoyIcon,
  PackageIcon,
  UserRoundIcon,
  type LucideIcon,
} from 'lucide-react';
import type { SharedCredentials } from '@/shared/components/credentials-share-dialog';
import type { RadioCardOption } from '@/shared/components/radio-cards';
import { loginIdentifier } from '@/shared/phone/phone';

/** Icône de chaque profil livré de DS-04 §3.1 */
const PROFILE_ICONS: Record<string, LucideIcon> = {
  PRO_CONFIRMATEUR: HeadsetIcon,
  PRO_MAGASINIER: PackageIcon,
  PRO_AGENT_SAV: LifeBuoyIcon,
  PRO_COMPTABLE: CalculatorIcon,
};

export function profileIcon(code: string | null | undefined): LucideIcon {
  return (code && PROFILE_ICONS[code]) || UserRoundIcon;
}

/** Options du choix de profil (une ligne d'explication par profil, DS-04 §3.1) */
export function profileOptions(
  roles: readonly TeamRole[],
  t: TFunction<'portal'>,
): RadioCardOption<string>[] {
  return roles.map((role) => ({
    value: role.id,
    icon: profileIcon(role.code),
    label: role.name,
    help: t(`team.profiles.${role.code ?? 'OTHER'}`, { defaultValue: '' }),
  }));
}

/**
 * Boutiques affectées au collaborateur, en texte (DS-04 §3.1 ligne 9) : « Toutes les boutiques »
 * sans affectation, sinon les noms connus (une boutique supprimée entre-temps n'est pas nommée).
 */
export function assignedShopsLabel(
  member: TeamMember,
  shops: readonly SubAccount[] | undefined,
  t: TFunction<'portal'>,
): string {
  if (member.subAccountIds.length === 0) return t('team.allShops');
  const names = member.subAccountIds
    .map((id) => shops?.find((shop) => shop.id === id)?.businessName)
    .filter((name): name is string => Boolean(name));
  return names.length > 0
    ? names.join(', ')
    : t('team.shopsCount', { count: member.subAccountIds.length });
}

/**
 * Message de connexion prêt à envoyer, écrit dans la langue du collaborateur (décision n° 47),
 * avec le lien de connexion du portail (décisions n° 61 et 70).
 */
export function shareOf(i18n: I18n, member: TeamMember, password: string): SharedCredentials {
  const t = i18n.getFixedT(member.locale, 'access');
  return {
    title: t('users.actions.share.title', { name: member.displayName }),
    message: t('users.actions.share.message', {
      name: member.displayName,
      identifier: loginIdentifier(member.email, member.phone),
      password,
      url: `${window.location.origin}/login`,
      interpolation: { escapeValue: false },
    }),
    phone: member.phone,
  };
}

/** Fiche mise en cache après une action, liste rechargée */
export function storeMember(queryClient: QueryClient, member: TeamMember): void {
  queryClient.setQueryData(getTeamGetQueryKey(member.id), member);
  void queryClient.invalidateQueries({ queryKey: getTeamListQueryKey() });
}
