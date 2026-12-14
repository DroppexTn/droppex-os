import type { DocumentKind } from '@droppex/api-client';
import { Button } from '@droppex/ui/components/button';
import { Spinner } from '@droppex/ui/components/spinner';
import { cn } from '@droppex/ui/lib/utils';
import {
  AlertCircleIcon,
  CheckCircle2Icon,
  FileTextIcon,
  UploadCloudIcon,
  XIcon,
} from 'lucide-react';
import { useId, useRef, useState, type DragEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { BlobImage } from '@/shared/components/blob-image';
import { problemCode, problemMessage } from '@/shared/errors';
import { DOCUMENT_MAX_BYTES, DOCUMENT_MIME_TYPES, formatBytes, isImageMime } from '@/shared/files';
import type { Upload } from './use-document-uploads';

/**
 * Dépôt des images d'une pièce légale (décision n° 88) : glisser-déposer ou choix de fichiers,
 * plusieurs à la fois ; aperçu, état de l'envoi et retrait de chaque fichier. Le nombre de fichiers
 * déjà gardés sur le compte (`existing`) compte dans la limite par catégorie.
 */
export function DocumentDropzone({
  kind,
  required,
  showLabel = true,
  uploads,
  existing = 0,
  max,
  error,
  disabled,
  onAdd,
  onRemove,
}: {
  kind: DocumentKind;
  required?: boolean;
  /** Libellé de la catégorie au-dessus de la zone ; masqué quand la section le porte déjà */
  showLabel?: boolean;
  uploads: Upload[];
  existing?: number;
  max: number;
  error?: string;
  disabled?: boolean;
  /** Ajoute les fichiers dans la limite ; renvoie le nombre de fichiers écartés */
  onAdd: (files: File[], room: number) => number;
  onRemove: (key: string) => void;
}) {
  const { t, i18n } = useTranslation('accounts');
  const inputId = useId();
  const helpId = `${inputId}-help`;
  const errorId = `${inputId}-error`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [skipped, setSkipped] = useState(0);
  const kept = uploads.filter((u) => u.status !== 'error').length + existing;
  const room = max - kept;
  const full = room <= 0;
  const maxSize = formatBytes(DOCUMENT_MAX_BYTES, i18n.language);

  const take = (files: File[]) => {
    if (files.length === 0) return;
    setSkipped(onAdd(files, room));
  };
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    if (!disabled) take([...event.dataTransfer.files]);
  };

  return (
    <div className="space-y-2" data-invalid={error ? true : undefined}>
      <p className={cn('text-xs font-semibold', !showLabel && 'sr-only')}>
        {t(`documents.kind.${kind}`)}
        {required ? (
          <span className="text-destructive" aria-hidden>
            {' '}
            *
          </span>
        ) : (
          <span className="font-normal text-muted-foreground"> {t('ui:form.optional')}</span>
        )}
      </p>
      <div
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled && !full) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'flex items-center gap-3 rounded-xl border border-dashed px-3 py-2.5 transition-colors',
          dragging ? 'border-primary bg-brand-50 dark:bg-brand-500/10' : 'bg-muted/30',
          error && 'border-destructive',
          (disabled || full) && 'opacity-60',
        )}
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-card max-sm:hidden">
          <UploadCloudIcon className="size-4 text-muted-foreground" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          {/* Glisser-déposer à la souris ; au toucher, on ajoute */}
          <span className="block text-sm font-medium">
            <span className="max-md:hidden">{t('documents.dropHint')}</span>
            <span className="md:hidden">{t('documents.dropHintTouch')}</span>
          </span>
          <span id={helpId} className="block text-xs text-muted-foreground">
            {full ? t('documents.full', { max }) : t('documents.formats', { size: maxSize })}
          </span>
        </span>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          multiple
          accept={DOCUMENT_MIME_TYPES.join(',')}
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => {
            take([...(event.target.files ?? [])]);
            event.target.value = '';
          }}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0 max-md:h-11"
          disabled={disabled || full}
          aria-label={t('documents.choose', { kind: t(`documents.kind.${kind}`) })}
          aria-invalid={Boolean(error)}
          aria-describedby={[error ? errorId : null, helpId].filter(Boolean).join(' ')}
          onClick={() => inputRef.current?.click()}
        >
          {t('documents.browse')}
        </Button>
      </div>

      {uploads.length > 0 && (
        <ul className="space-y-2" aria-label={t(`documents.kind.${kind}`)}>
          {uploads.map((upload) => (
            <li key={upload.key} className="flex items-center gap-3 rounded-xl border bg-card p-2">
              {isImageMime(upload.file.type) && upload.status !== 'error' ? (
                <BlobImage
                  blob={upload.file}
                  alt=""
                  className="size-12 shrink-0 rounded-lg border object-cover"
                />
              ) : (
                <span className="flex size-12 shrink-0 items-center justify-center rounded-lg border bg-muted">
                  <FileTextIcon className="size-5 text-muted-foreground" aria-hidden />
                </span>
              )}
              <span className="min-w-0 flex-1 space-y-0.5">
                <span className="block truncate text-sm font-medium" dir="auto">
                  {upload.file.name}
                </span>
                <UploadState upload={upload} />
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="shrink-0 max-md:size-11"
                aria-label={t('documents.remove', { name: upload.file.name })}
                onClick={() => onRemove(upload.key)}
              >
                <XIcon aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}

      {skipped > 0 && (
        <p className="text-xs text-warning" role="status">
          {t('documents.skipped', { count: skipped, max })}
        </p>
      )}
      {error && (
        <p id={errorId} className="flex items-center gap-1 text-xs text-destructive">
          <AlertCircleIcon className="size-3.5 shrink-0" aria-hidden />
          {error}
        </p>
      )}
    </div>
  );
}

function UploadState({ upload }: { upload: Upload }) {
  const { t, i18n } = useTranslation('accounts');
  const size = formatBytes(upload.file.size, i18n.language);
  if (upload.status === 'uploading') {
    return (
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground" role="status">
        <Spinner className="size-3.5" />
        {t('documents.uploading')}
      </span>
    );
  }
  if (upload.status === 'done') {
    return (
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <CheckCircle2Icon className="size-3.5 text-success" aria-hidden />
        {t('documents.uploaded', { size })}
      </span>
    );
  }
  // Refus du serveur ou du proxy devant l'API (413, 415) : même message que le contrôle local
  const code =
    upload.error === 'TYPE' || upload.error === 'SIZE' ? null : problemCode(upload.error);
  const kind =
    upload.error === 'TYPE' || code === 'FILE_TYPE_NOT_ALLOWED' || code === 'UNSUPPORTED_MEDIA_TYPE'
      ? 'TYPE'
      : upload.error === 'SIZE' || code === 'FILE_TOO_LARGE' || code === 'PAYLOAD_TOO_LARGE'
        ? 'SIZE'
        : null;
  const message =
    kind === 'TYPE'
      ? t('documents.problem.TYPE')
      : kind === 'SIZE'
        ? t('documents.problem.SIZE', {
            size: formatBytes(DOCUMENT_MAX_BYTES, i18n.language),
          })
        : problemMessage(t, upload.error);
  return (
    <span className="flex items-center gap-1.5 text-xs text-destructive" role="alert">
      <AlertCircleIcon className="size-3.5 shrink-0" aria-hidden />
      {message}
    </span>
  );
}
