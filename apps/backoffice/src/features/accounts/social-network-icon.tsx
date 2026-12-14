import type { SocialNetwork } from '@droppex/api-client';
import { cn } from '@droppex/ui/lib/utils';
import { GlobeIcon, LinkIcon } from 'lucide-react';
import {
  siFacebook,
  siInstagram,
  siSnapchat,
  siTelegram,
  siTiktok,
  siWhatsapp,
  siX,
  siYoutube,
  type SimpleIcon,
} from 'simple-icons';

/** Logo officiel de chaque réseau (Simple Icons, CC0) ; site web et autre : icônes génériques */
const BRAND: Partial<Record<SocialNetwork, SimpleIcon>> = {
  FACEBOOK: siFacebook,
  INSTAGRAM: siInstagram,
  TIKTOK: siTiktok,
  WHATSAPP: siWhatsapp,
  YOUTUBE: siYoutube,
  SNAPCHAT: siSnapchat,
  X: siX,
  TELEGRAM: siTelegram,
};

/** Fonds clairs (Snapchat) : logo noir pour rester lisible */
const DARK_GLYPH: ReadonlySet<SocialNetwork> = new Set(['SNAPCHAT']);

/**
 * Pastille du réseau d'un lien (décision n° 92) : logo blanc sur la couleur de la marque, comme une
 * icône d'application. Décorative : le nom du réseau est toujours écrit à côté.
 */
export function SocialNetworkIcon({
  network,
  className,
}: {
  network: SocialNetwork;
  className?: string;
}) {
  const brand = BRAND[network];
  const box = cn(
    'inline-flex size-5 shrink-0 items-center justify-center rounded-md ring-1 ring-black/5 dark:ring-white/15',
    className,
  );
  if (!brand) {
    const Icon = network === 'WEBSITE' ? GlobeIcon : LinkIcon;
    return (
      <span className={cn(box, 'bg-muted text-muted-foreground')} aria-hidden>
        <Icon className="size-3" />
      </span>
    );
  }
  return (
    <span className={box} style={{ backgroundColor: `#${brand.hex}` }} aria-hidden>
      <svg
        viewBox="0 0 24 24"
        className={cn('size-3', DARK_GLYPH.has(network) ? 'fill-black' : 'fill-white')}
      >
        <path d={brand.path} />
      </svg>
    </span>
  );
}
