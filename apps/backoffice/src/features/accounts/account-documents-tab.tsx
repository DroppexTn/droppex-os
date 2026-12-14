import {
  accountsAddDocuments,
  accountsRemoveDocument,
  getAccountsDocumentContentQueryOptions,
  useAccountsDocumentContent,
  type Account,
  type AccountDocument,
  type DocumentKind,
} from '@droppex/api-client';
import { formatDate, type Language } from '@droppex/i18n';
import { Button } from '@droppex/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@droppex/ui/components/dialog';
import { Spinner } from '@droppex/ui/components/spinner';
import { useQueryClient } from '@tanstack/react-query';
import { DownloadIcon, EyeIcon, FileTextIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { BlobImage } from '@/shared/components/blob-image';
import { ConfirmDialog } from '@/shared/components/confirm-dialog';
import { FormSection } from '@/shared/components/form-section';
import { Hint } from '@/shared/components/hint';
import { ProblemAlert } from '@/shared/components/states';
import { problemMessage } from '@/shared/errors';
import { formatBytes, isImageMime, saveBlob } from '@/shared/files';
import { FEATURES } from '@/shared/permissions/permissions';
import { useCan } from '@/shared/permissions/use-can';
import {
  DOCUMENT_KINDS,
  DOCUMENT_KINDS_FOR,
  DOCUMENTS_PER_KIND_MAX,
  REQUIRED_DOCUMENT,
} from './account-form';
import { DocumentDropzone } from './document-dropzone';
import { useAccountCache } from './use-account-cache';
import { useDocumentUploads } from './use-document-uploads';

/**
 * Pièces jointes du compte : pièces légales (décision n° 88) et RIB (décision n° 91). Consultation
 * (lecture par le client de l'API, jeton compris), ajout et retrait avec `accounts` Édition. La
 * dernière image d'une pièce exigée (celle du type fiscal, le RIB en virement) ne se retire pas. Le
 * RIB s'ajoute aussi en espèces : il doit être joint avant de passer en virement.
 */
export function AccountDocumentsTab({ account }: { account: Account }) {
  const { t } = useTranslation('accounts');
  const required: DocumentKind[] =
    account.payoutMethod === 'BANK_TRANSFER'
      ? [REQUIRED_DOCUMENT[account.fiscalType], 'RIB']
      : [REQUIRED_DOCUMENT[account.fiscalType]];
  const allowed: readonly DocumentKind[] = [...DOCUMENT_KINDS_FOR[account.fiscalType], 'RIB'];
  // Pièces du type fiscal, la pièce exigée d'abord ; une pièce d'un autre type (compte passé de
  // personne morale à personne physique) reste visible et retirable, sans ajout (décision n° 90)
  const kinds: DocumentKind[] = [
    ...allowed,
    ...DOCUMENT_KINDS.filter(
      (k) => !allowed.includes(k) && account.documents.some((d) => d.kind === k),
    ),
  ];
  return (
    <div className="space-y-6">
      {kinds.map((kind) => (
        <KindSection
          key={kind}
          account={account}
          kind={kind}
          required={required.includes(kind)}
          canAdd={allowed.includes(kind)}
        />
      ))}
      <p className="text-sm text-muted-foreground">{t('documents.tabHelp')}</p>
    </div>
  );
}

function KindSection({
  account,
  kind,
  required,
  canAdd,
}: {
  account: Account;
  kind: DocumentKind;
  required: boolean;
  canAdd: boolean;
}) {
  const { t } = useTranslation('accounts');
  const canWrite = useCan(FEATURES.accounts, 'WRITE');
  const cache = useAccountCache();
  const uploads = useDocumentUploads();
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [removing, setRemoving] = useState<AccountDocument | null>(null);
  const documents = account.documents.filter((d) => d.kind === kind);
  const ready = uploads.uploads.filter((u) => u.status === 'done' && u.fileId);
  // Décision n° 88 : la dernière image de la pièce exigée reste
  const lastRequired = required && documents.length <= 1;

  const add = async () => {
    setError(null);
    setAdding(true);
    try {
      const updated = await accountsAddDocuments(account.id, {
        version: account.version,
        documents: ready.map((u) => ({ kind, fileId: u.fileId! })),
      });
      cache.store(updated);
      uploads.clear();
      toast.success(t('documents.added', { count: ready.length }));
    } catch (caught) {
      setError(caught);
    } finally {
      setAdding(false);
    }
  };

  return (
    <FormSection
      title={
        <span className="flex items-center gap-2">
          {t(`documents.kind.${kind}`)}
          <span className="text-sm font-normal text-muted-foreground">
            {required ? t('documents.requiredBadge') : t('documents.optionalBadge')}
          </span>
        </span>
      }
      description={t(`documents.kindHelp.${kind}`)}
    >
      {documents.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('documents.none')}</p>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {documents.map((document, index) => (
            <DocumentCard
              key={document.id}
              account={account}
              document={document}
              name={t('documents.itemName', { kind: t(`documents.kind.${kind}`), n: index + 1 })}
              canRemove={canWrite}
              removeLocked={lastRequired}
              onRemove={() => setRemoving(document)}
            />
          ))}
        </ul>
      )}

      {canWrite && canAdd && (
        <div className="space-y-3 border-t pt-4">
          {error !== null && (
            <ProblemAlert
              error={error}
              onReload={() => {
                setError(null);
                void cache.reload(account.id);
              }}
            />
          )}
          <DocumentDropzone
            kind={kind}
            required={required}
            showLabel={false}
            uploads={uploads.uploads}
            existing={documents.length}
            max={DOCUMENTS_PER_KIND_MAX}
            onAdd={(files, room) => uploads.add(kind, files, room)}
            onRemove={uploads.remove}
          />
          {uploads.uploads.length > 0 && (
            <div className="flex justify-end">
              <Button
                type="button"
                className="max-md:h-11"
                disabled={uploads.busy || ready.length === 0 || adding}
                onClick={() => void add()}
              >
                {adding ? <Spinner /> : <PlusIcon aria-hidden />}
                {t('documents.add', {
                  count: ready.length,
                  kind: t(`documents.kind.${kind}`),
                })}
              </Button>
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        destructive
        icon={Trash2Icon}
        title={t('documents.removeDialog.title')}
        description={t('documents.removeDialog.description', {
          kind: t(`documents.kind.${kind}`),
        })}
        confirmLabel={t('documents.removeDialog.confirm')}
        pendingLabel={t('documents.removeDialog.pending')}
        onReload={() => void cache.reload(account.id)}
        onConfirm={async () => {
          if (!removing) return;
          await accountsRemoveDocument(account.id, removing.id, { version: account.version });
          await cache.reload(account.id);
          toast.success(t('documents.removed'));
        }}
      />
    </FormSection>
  );
}

function DocumentCard({
  account,
  document,
  name,
  canRemove,
  removeLocked,
  onRemove,
}: {
  account: Account;
  document: AccountDocument;
  name: string;
  canRemove: boolean;
  removeLocked: boolean;
  onRemove: () => void;
}) {
  const { t, i18n } = useTranslation('accounts');
  const queryClient = useQueryClient();
  const image = isImageMime(document.mime);
  const content = useAccountsDocumentContent(account.id, document.id, {
    query: { enabled: image, staleTime: Infinity },
  });
  const [viewing, setViewing] = useState(false);
  const [pending, setPending] = useState(false);
  const date = formatDate(new Date(document.createdAt), i18n.language as Language);

  const download = async () => {
    setPending(true);
    try {
      const blob = await queryClient.fetchQuery(
        getAccountsDocumentContentQueryOptions(account.id, document.id),
      );
      const extension = document.mime === 'application/pdf' ? 'pdf' : document.mime.split('/')[1];
      saveBlob(
        blob,
        `${document.kind.toLowerCase()}-${document.createdAt.slice(0, 10)}.${extension}`,
      );
    } catch (caught) {
      toast.error(problemMessage(t, caught));
    } finally {
      setPending(false);
    }
  };

  const removeButton = (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="max-md:size-11"
      aria-label={t('documents.removeItem', { name })}
      disabled={removeLocked}
      onClick={onRemove}
    >
      <Trash2Icon aria-hidden />
    </Button>
  );

  return (
    <li className="flex items-center gap-3 rounded-xl border bg-card p-2">
      {image && content.data ? (
        <button
          type="button"
          className="shrink-0 rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          aria-label={t('documents.view', { name })}
          onClick={() => setViewing(true)}
        >
          <BlobImage
            blob={content.data}
            alt=""
            className="size-14 rounded-lg border object-cover"
          />
        </button>
      ) : (
        <span className="flex size-14 shrink-0 items-center justify-center rounded-lg border bg-muted">
          {image && content.isPending ? (
            <Spinner />
          ) : (
            <FileTextIcon className="size-5 text-muted-foreground" aria-hidden />
          )}
        </span>
      )}
      <span className="min-w-0 flex-1 space-y-0.5">
        <span className="block truncate text-sm font-medium">{name}</span>
        <span className="block text-xs text-muted-foreground">
          {t(`documents.mime.${image ? 'image' : 'pdf'}`)} ·{' '}
          {formatBytes(document.size, i18n.language)} · {date}
        </span>
      </span>
      <span className="flex shrink-0 items-center">
        {image && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="max-md:size-11"
            aria-label={t('documents.view', { name })}
            disabled={!content.data}
            onClick={() => setViewing(true)}
          >
            <EyeIcon aria-hidden />
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="max-md:size-11"
          aria-label={t('documents.download', { name })}
          disabled={pending}
          onClick={() => void download()}
        >
          {pending ? <Spinner /> : <DownloadIcon aria-hidden />}
        </Button>
        {canRemove &&
          (removeLocked ? (
            <Hint label={t('documents.lastRequired')}>
              <span tabIndex={0} className="inline-flex rounded-xl">
                {removeButton}
              </span>
            </Hint>
          ) : (
            removeButton
          ))}
      </span>

      {image && content.data && (
        <Dialog open={viewing} onOpenChange={setViewing}>
          <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
            <DialogHeader>
              <DialogTitle>{name}</DialogTitle>
              <DialogDescription>
                {account.businessName} · {date}
              </DialogDescription>
            </DialogHeader>
            <BlobImage
              blob={content.data}
              alt={name}
              className="mx-auto max-h-[70dvh] w-auto rounded-lg border object-contain"
            />
          </DialogContent>
        </Dialog>
      )}
    </li>
  );
}
