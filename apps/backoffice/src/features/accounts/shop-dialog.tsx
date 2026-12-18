import {
  accountsSubAccountsCreate,
  accountsSubAccountsUpdate,
  accountsSubAccountsUploadLogo,
  getAccountsSubAccountsListQueryKey,
  getAccountsSubAccountsLogoQueryKey,
  useAccountsSubAccountsLogo,
  type Account,
  type SubAccount,
  type SubAccountUpdateBody,
} from '@droppex/api-client';
import { Button } from '@droppex/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@droppex/ui/components/dialog';
import { Input } from '@droppex/ui/components/input';
import { Spinner } from '@droppex/ui/components/spinner';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircleIcon,
  CheckCircle2Icon,
  ImageIcon,
  PlusIcon,
  SaveIcon,
  Trash2Icon,
  UploadCloudIcon,
} from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { BlobImage } from '@/shared/components/blob-image';
import { Field } from '@/shared/components/field';
import { ProblemAlert } from '@/shared/components/states';
import { SubmitButton } from '@/shared/components/submit-button';
import { applyServerFieldErrors, problemCode, problemMessage } from '@/shared/errors';
import { fileProblem, formatBytes, LOGO_MAX_BYTES, LOGO_MIME_TYPES } from '@/shared/files';
import { useFormErrorFocus } from '@/shared/forms/focus-first-error';

const FIELDS = ['businessName'] as const;

/**
 * Logo choisi dans la fenêtre : gardé tel quel (`keep`, logo existant ou aucun), retiré
 * (`remove`), en cours d'envoi, envoyé (`fileId` à citer) ou refusé.
 */
type LogoState =
  | { kind: 'keep' }
  | { kind: 'remove' }
  | { kind: 'uploading'; file: File }
  | { kind: 'ready'; file: File; fileId: string }
  | { kind: 'error'; file: File; error: unknown };

/**
 * Création ou modification d'une boutique (DS-04 §10, décision n° 104) : nom commercial, unique
 * dans le compte (`SUB_ACCOUNT_NAME_TAKEN` placé sous le champ), et logo facultatif envoyé dès son
 * choix par `POST /accounts/sub-account-files`, puis cité par `logoFileId` (`null` : retiré).
 */
export function ShopDialog({
  account,
  shop,
  open,
  onOpenChange,
}: {
  account: Account;
  /** Boutique à modifier ; absente : création */
  shop?: SubAccount | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation('accounts');
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {shop ? t('shops.dialog.editTitle') : t('shops.dialog.createTitle')}
          </DialogTitle>
          <DialogDescription>
            {shop
              ? t('shops.dialog.editDescription', {
                  name: shop.businessName,
                  account: account.businessName,
                })
              : t('shops.dialog.createDescription', { account: account.businessName })}
          </DialogDescription>
        </DialogHeader>
        {/* Monté à chaque ouverture : formulaire et logo repartent de la boutique */}
        <ShopForm
          key={shop?.id ?? 'new'}
          account={account}
          shop={shop ?? null}
          onBusy={setBusy}
          onClose={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function ShopForm({
  account,
  shop,
  onBusy,
  onClose,
}: {
  account: Account;
  shop: SubAccount | null;
  onBusy: (busy: boolean) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation('accounts');
  const queryClient = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const [logo, setLogo] = useState<LogoState>({ kind: 'keep' });
  const schema = useMemo(() => z.object({ businessName: z.string().trim().min(2).max(80) }), []);
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    shouldFocusError: false,
    values: { businessName: shop?.businessName ?? '' },
  });
  const { errors, isSubmitting } = form.formState;
  const { formRef, focusFirstError } = useFormErrorFocus();
  useEffect(() => onBusy(isSubmitting), [isSubmitting, onBusy]);

  const uploading = logo.kind === 'uploading';

  const submit = form.handleSubmit(async (values) => {
    if (uploading) return;
    setError(null);
    try {
      const logoFileId =
        logo.kind === 'ready' ? logo.fileId : logo.kind === 'remove' ? null : undefined;
      if (shop) {
        const body: SubAccountUpdateBody = {
          version: shop.version,
          ...(values.businessName !== shop.businessName && { businessName: values.businessName }),
          ...(logoFileId !== undefined && { logoFileId }),
        };
        if (Object.keys(body).length > 1) {
          await accountsSubAccountsUpdate(account.id, shop.id, body);
          void queryClient.invalidateQueries({
            queryKey: getAccountsSubAccountsLogoQueryKey(account.id, shop.id),
          });
          toast.success(t('shops.saved'));
        }
      } else {
        await accountsSubAccountsCreate(account.id, {
          businessName: values.businessName,
          ...(logoFileId && { logoFileId }),
        });
        toast.success(t('shops.created'));
      }
      await queryClient.invalidateQueries({
        queryKey: getAccountsSubAccountsListQueryKey(account.id),
      });
      onClose();
    } catch (caught) {
      if (applyServerFieldErrors(t, caught, form.setError, FIELDS)) focusFirstError();
      else setError(caught);
    }
  });

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(event) => void submit(event)}
      className="space-y-5"
      aria-busy={isSubmitting || undefined}
    >
      {error !== null && (
        <ProblemAlert
          error={error}
          onReload={() => {
            setError(null);
            void queryClient.invalidateQueries({
              queryKey: getAccountsSubAccountsListQueryKey(account.id),
            });
            onClose();
          }}
        />
      )}
      <Field
        label={t('shops.form.name')}
        required
        help={t('shops.form.nameHelp')}
        error={errors.businessName?.message}
      >
        {(control) => (
          <Input
            {...control}
            {...form.register('businessName')}
            autoComplete="organization"
            maxLength={80}
            dir="auto"
          />
        )}
      </Field>
      <LogoPicker
        account={account}
        shop={shop ?? null}
        state={logo}
        disabled={isSubmitting}
        onChange={setLogo}
      />
      <DialogFooter className="max-md:flex-col-reverse">
        <Button
          type="button"
          variant="outline"
          className="max-md:h-11"
          disabled={isSubmitting}
          onClick={onClose}
        >
          {t('ui:actions.cancel')}
        </Button>
        <SubmitButton
          className="max-md:h-11"
          pending={isSubmitting}
          pendingLabel={shop ? t('ui:actions.saving') : t('shops.dialog.creating')}
          disabled={uploading}
          icon={shop ? <SaveIcon aria-hidden /> : <PlusIcon aria-hidden />}
        >
          {shop ? t('ui:actions.save') : t('shops.dialog.create')}
        </SubmitButton>
      </DialogFooter>
      {uploading && (
        <p className="text-xs text-muted-foreground" role="status">
          {t('shops.form.waitUpload')}
        </p>
      )}
    </form>
  );
}

/**
 * Choix du logo : aperçu (logo actuel lu par le client de l'API, ou fichier choisi), bouton
 * « Choisir » / « Remplacer » et « Retirer ». Le fichier part aussitôt par
 * `POST /accounts/sub-account-files` ; refus local du type et de la taille avant envoi.
 */
function LogoPicker({
  account,
  shop,
  state,
  disabled,
  onChange,
}: {
  account: Account;
  shop: SubAccount | null;
  state: LogoState;
  disabled: boolean;
  onChange: (state: LogoState) => void;
}) {
  const { t, i18n } = useTranslation('accounts');
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const current = useAccountsSubAccountsLogo(account.id, shop?.id ?? '', {
    query: { enabled: Boolean(shop?.logo) && state.kind === 'keep', staleTime: Infinity },
  });
  const maxSize = formatBytes(LOGO_MAX_BYTES, i18n.language);
  const hasExisting = Boolean(shop?.logo) && state.kind === 'keep';
  const hasNew = state.kind === 'ready' || state.kind === 'uploading';
  const hasAny = hasExisting || hasNew;

  const pick = (file: File | undefined) => {
    if (!file) return;
    const problem = fileProblem(file, LOGO_MAX_BYTES, LOGO_MIME_TYPES);
    if (problem) {
      onChange({ kind: 'error', file, error: problem });
      return;
    }
    onChange({ kind: 'uploading', file });
    accountsSubAccountsUploadLogo({ file }).then(
      (stored) => onChange({ kind: 'ready', file, fileId: stored.fileId }),
      (error: unknown) => onChange({ kind: 'error', file, error }),
    );
  };

  return (
    <div className="space-y-1.5">
      <p className="text-xs font-semibold">
        {t('shops.form.logo')}
        <span className="font-normal text-muted-foreground"> {t('ui:form.optional')}</span>
      </p>
      <div className="flex items-center gap-3 rounded-xl border bg-muted/30 p-3">
        <span className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-card">
          {state.kind === 'ready' || state.kind === 'uploading' ? (
            <BlobImage blob={state.file} alt="" className="size-full object-contain" />
          ) : hasExisting && current.data ? (
            <BlobImage blob={current.data} alt="" className="size-full object-contain" />
          ) : hasExisting && current.isPending ? (
            <Spinner />
          ) : (
            <ImageIcon className="size-6 text-muted-foreground" aria-hidden />
          )}
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          <LogoStatus state={state} help={t('shops.form.logoHelp', { size: maxSize })} />
          <div className="flex flex-wrap gap-2">
            <input
              ref={inputRef}
              id={inputId}
              type="file"
              accept={LOGO_MIME_TYPES.join(',')}
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={(event) => {
                pick(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="max-md:h-11"
              disabled={disabled || state.kind === 'uploading'}
              onClick={() => inputRef.current?.click()}
            >
              <UploadCloudIcon aria-hidden />
              {hasAny ? t('shops.form.replace') : t('shops.form.choose')}
            </Button>
            {(hasAny || state.kind === 'error') && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="max-md:h-11"
                disabled={disabled || state.kind === 'uploading'}
                onClick={() => onChange(shop?.logo ? { kind: 'remove' } : { kind: 'keep' })}
              >
                <Trash2Icon aria-hidden />
                {t('shops.form.remove')}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function LogoStatus({ state, help }: { state: LogoState; help: string }) {
  const { t, i18n } = useTranslation('accounts');
  if (state.kind === 'uploading') {
    return (
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground" role="status">
        <Spinner className="size-3.5" />
        {t('shops.form.uploading')}
      </p>
    );
  }
  if (state.kind === 'ready') {
    return (
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <CheckCircle2Icon className="size-3.5 text-success" aria-hidden />
        {t('shops.form.uploaded', { size: formatBytes(state.file.size, i18n.language) })}
      </p>
    );
  }
  if (state.kind === 'error') {
    // Refus du serveur ou du proxy devant l'API (413, 415) : même message que le contrôle local
    const code = state.error === 'TYPE' || state.error === 'SIZE' ? null : problemCode(state.error);
    const kind =
      state.error === 'TYPE' ||
      code === 'FILE_TYPE_NOT_ALLOWED' ||
      code === 'UNSUPPORTED_MEDIA_TYPE'
        ? 'TYPE'
        : state.error === 'SIZE' || code === 'FILE_TOO_LARGE' || code === 'PAYLOAD_TOO_LARGE'
          ? 'SIZE'
          : null;
    return (
      <p className="flex items-center gap-1.5 text-xs text-destructive" role="alert">
        <AlertCircleIcon className="size-3.5 shrink-0" aria-hidden />
        {kind === 'TYPE'
          ? t('shops.form.problem.TYPE')
          : kind === 'SIZE'
            ? t('shops.form.problem.SIZE', { size: formatBytes(LOGO_MAX_BYTES, i18n.language) })
            : problemMessage(t, state.error)}
      </p>
    );
  }
  return <p className="text-xs text-muted-foreground">{help}</p>;
}
