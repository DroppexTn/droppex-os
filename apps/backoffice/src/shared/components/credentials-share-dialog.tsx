import { Button } from '@droppex/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@droppex/ui/components/dialog';
import { Label } from '@droppex/ui/components/label';
import { CopyIcon, MessageCircleIcon, TriangleAlertIcon } from 'lucide-react';
import { useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

export interface SharedCredentials {
  /** Titre de la fenêtre (« Accès de … ») */
  title: string;
  /** Message prêt à envoyer, mot de passe compris, déjà traduit */
  message: string;
  /** Numéro au format +216…, pour ouvrir WhatsApp sur la bonne conversation */
  phone: string | null;
}

/**
 * Message de connexion prêt à envoyer (WhatsApp ou autre) après des accès copiés (décisions n° 61
 * et 70). Le mot de passe n'est montré qu'ici, une seule fois : rien n'est gardé après la fermeture.
 */
export function CredentialsShareDialog({
  shared,
  onClose,
}: {
  shared: SharedCredentials | null;
  onClose: () => void;
}) {
  const { t } = useTranslation('access');
  const messageId = useId();
  const copyRef = useRef<HTMLButtonElement>(null);
  if (!shared) return null;
  const { title, message, phone } = shared;
  const whatsapp = `https://wa.me/${phone ? phone.replace(/^\+/, '') : ''}?text=${encodeURIComponent(message)}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      toast.success(t('users.actions.share.copied'));
    } catch {
      toast.error(t('users.actions.share.copyFailed'));
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto sm:max-w-lg"
        onOpenAutoFocus={(event) => {
          // Focus sur « Copier le message », l'action attendue, plutôt que sur le texte
          event.preventDefault();
          copyRef.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{t('users.actions.share.description')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor={messageId}>{t('users.actions.share.messageLabel')}</Label>
          <textarea
            id={messageId}
            readOnly
            value={message}
            rows={9}
            dir="auto"
            className="field-sizing-content min-h-48 w-full resize-none rounded-lg border bg-muted/40 p-3 text-sm leading-relaxed break-words focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          />
          <p className="flex gap-2 text-xs text-muted-foreground">
            <TriangleAlertIcon className="size-4 shrink-0 text-warning" aria-hidden />
            {t('users.actions.share.once')}
          </p>
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          <Button variant="ghost" className="max-sm:h-11" onClick={onClose}>
            {t('users.actions.share.done')}
          </Button>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button asChild variant="outline" className="max-sm:h-11">
              <a href={whatsapp} target="_blank" rel="noopener noreferrer">
                <MessageCircleIcon aria-hidden />
                {t('users.actions.share.whatsapp')}
              </a>
            </Button>
            <Button ref={copyRef} className="max-sm:h-11" onClick={() => void copy()}>
              <CopyIcon aria-hidden />
              {t('users.actions.share.copy')}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
