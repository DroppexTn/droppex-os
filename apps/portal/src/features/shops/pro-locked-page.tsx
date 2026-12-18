import { Button } from '@droppex/ui/components/button';
import { LockIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useMe } from '@/shared/auth/use-me';
import { OfferPill } from '@/shared/components/offer-pill';
import { PageHeader } from '@/shared/components/page-header';
import { EmptyState } from '@/shared/components/states';

/**
 * Fonction Pro Sender vue par un compte Dropship Lite (DS-03 §1.1 : visible, verrouillée 🔒 PRO).
 * Page provisoire : la fenêtre « Activer Pro Sender (Essai / Abonnement) » de DS-03 §9.2 attend la
 * question n° 20 (prix, essai, abonnement) et le module `notifications` ; rien n'est inventé ici.
 */
export function ProLockedPage({ title }: { title: string }) {
  const { t } = useTranslation('portal');
  const me = useMe();
  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        documentTitle={title}
        badges={me.account && <OfferPill offer={me.account.offer} />}
      />
      <EmptyState
        icon={LockIcon}
        title={t('pro.locked.title')}
        description={t('pro.locked.description')}
        action={
          <Button asChild variant="outline">
            <Link to="/">{t('pro.locked.back')}</Link>
          </Button>
        }
      />
    </div>
  );
}
