import {
  getLabelsFindQueryKey,
  getParcelsFindQueryKey,
  getParcelsListQueryKey,
  labelsPdf,
  labelsRequest,
  useLabelsFind,
  type LabelFormat,
} from '@droppex/api-client';
import { IdempotencyAttempt, idempotent } from '@droppex/api-client/http';
import { Alert, AlertTitle } from '@droppex/ui/components/alert';
import { Button } from '@droppex/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@droppex/ui/components/dialog';
import { Spinner } from '@droppex/ui/components/spinner';
import { cn } from '@droppex/ui/lib/utils';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircleIcon,
  CheckCircle2Icon,
  DownloadIcon,
  ExternalLinkIcon,
  InfoIcon,
  PrinterIcon,
  RotateCcwIcon,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ProblemAlert } from '@/shared/components/states';
import { RadioCards, type RadioCardOption } from '@/shared/components/radio-cards';
import { realtime } from '@/shared/realtime';
import {
  countLabels,
  countPages,
  isLabelsCompleted,
  LABEL_FORMATS,
  LABELS_COMPLETED_MESSAGE,
  readLabelFormat,
  saveLabelFormat,
  type LabelTarget,
} from './labels';

/** Interrogation de secours si le message temps réel n'arrive pas (DAT §9) */
const POLL_MS = 1500;
/** Au-delà, l'attente est signalée (préparation habituelle : quelques secondes, DAT §15) */
const SLOW_MS = 20_000;

/**
 * Impression des bordereaux d'un ou plusieurs colis (DS-03 §4.2 et §5.1, DS-04 §5 ; décisions
 * n° 117 à 120). Trois temps : choix du format (A4, A4 éco 2 ou 4 par page, le dernier retenu sur
 * ce poste), préparation du PDF par le serveur (`POST /labels`, fin annoncée par le temps réel avec
 * une interrogation de secours), puis Imprimer / Télécharger (Ouvrir sur mobile, où l'impression
 * depuis la page n'est pas fiable).
 */
export function PrintLabelsDialog({
  parcels,
  onOpenChange,
  onPrinted,
}: {
  /** Colis à imprimer ; `null` : fenêtre fermée */
  parcels: readonly LabelTarget[] | null;
  onOpenChange: (open: boolean) => void;
  /** Lot prêt (pour vider une sélection, par exemple) */
  onPrinted?: () => void;
}) {
  return (
    <Dialog open={parcels !== null} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        {parcels && (
          <PrintLabelsBody
            parcels={parcels}
            onClose={() => onOpenChange(false)}
            onPrinted={onPrinted}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function PrintLabelsBody({
  parcels,
  onClose,
  onPrinted,
}: {
  parcels: readonly LabelTarget[];
  onClose: () => void;
  onPrinted?: () => void;
}) {
  const { t } = useTranslation('portal');
  const queryClient = useQueryClient();
  const [format, setFormat] = useState<LabelFormat>(readLabelFormat);
  const [batchId, setBatchId] = useState<string | null>(null);
  const [requesting, setRequesting] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const attempt = useState(() => new IdempotencyAttempt())[0];
  const labels = countLabels(parcels);
  const single = parcels.length === 1 ? parcels[0] : undefined;

  const batch = useLabelsFind(batchId ?? '', {
    query: {
      enabled: batchId !== null,
      refetchInterval: (query) => (query.state.data?.status === 'PENDING' ? POLL_MS : false),
    },
  });
  const status = batch.data?.status;

  // Jamais d'attente muette : passé SLOW_MS, la fenêtre dit que la préparation tarde
  const [slowBatch, setSlowBatch] = useState<string | null>(null);
  useEffect(() => {
    if (!batchId || status !== 'PENDING') return;
    const timer = setTimeout(() => setSlowBatch(batchId), SLOW_MS);
    return () => clearTimeout(timer);
  }, [batchId, status]);
  const slow = slowBatch !== null && slowBatch === batchId && status === 'PENDING';

  // Fin du lot annoncée par le serveur dans la salle du compte : relire l'état tout de suite
  useEffect(() => {
    if (!batchId) return;
    const onCompleted = (message: unknown) => {
      if (!isLabelsCompleted(message) || message.id !== batchId) return;
      void queryClient.invalidateQueries({ queryKey: getLabelsFindQueryKey(batchId) });
    };
    realtime.on(LABELS_COMPLETED_MESSAGE, onCompleted);
    return () => {
      realtime.off(LABELS_COMPLETED_MESSAGE, onCompleted);
    };
  }, [batchId, queryClient]);

  // Lot prêt : les colis portent maintenant « Imprimé » (décision n° 119)
  const notified = useRef<string | null>(null);
  useEffect(() => {
    if (status !== 'READY' || !batchId || notified.current === batchId) return;
    notified.current = batchId;
    void queryClient.invalidateQueries({ queryKey: getParcelsListQueryKey() });
    for (const parcel of parcels) {
      void queryClient.invalidateQueries({ queryKey: getParcelsFindQueryKey(parcel.ref) });
    }
    onPrinted?.();
  }, [status, batchId, parcels, queryClient, onPrinted]);

  const request = async () => {
    setRequesting(true);
    setError(null);
    saveLabelFormat(format);
    try {
      // Une Idempotency-Key par tentative (DAT §8) : un double clic ne prépare qu'un lot
      const created = await labelsRequest(
        { parcelIds: parcels.map((p) => p.id), format },
        idempotent(attempt.key()),
      );
      attempt.settle();
      // Réponse du serveur affichée tout de suite, mais tenue pour périmée : l'état est relu aussitôt
      queryClient.setQueryData(getLabelsFindQueryKey(created.id), created, { updatedAt: 0 });
      setBatchId(created.id);
    } catch (caught) {
      attempt.settle(caught);
      setError(caught);
    } finally {
      setRequesting(false);
    }
  };

  const retry = () => {
    setBatchId(null);
    notified.current = null;
    void request();
  };

  const formatOptions: RadioCardOption<LabelFormat>[] = LABEL_FORMATS.map((value) => ({
    value,
    icon: SHEET_ICONS[value],
    label: t(`labels.formats.${value}.label`),
    help: t(`labels.formats.${value}.help`),
  }));
  const pages = batch.data?.pageCount ?? countPages(labels, format);
  const labelTotal = batch.data?.labelCount ?? labels;

  return (
    <>
      <DialogHeader className="sm:text-start">
        <DialogTitle>
          {single
            ? t('labels.titleOne', { ref: single.ref })
            : t('labels.titleMany', { count: parcels.length })}
        </DialogTitle>
        <DialogDescription>
          {t('labels.summary', { count: labelTotal })}
          {' · '}
          {t('labels.pages', { count: pages })}
        </DialogDescription>
      </DialogHeader>

      {batchId === null ? (
        <div className="space-y-4">
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">{t('labels.formatLegend')}</legend>
            <RadioCards
              id="label-format"
              value={format}
              onChange={setFormat}
              options={formatOptions}
              disabled={requesting}
              className="grid-cols-1 sm:grid-cols-3"
            />
          </fieldset>
          <p className="flex items-start gap-2 rounded-xl bg-muted/60 p-3 text-xs text-muted-foreground">
            <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
            {t('labels.scaleTip')}
          </p>
          {error !== null && <ProblemAlert error={error} />}
        </div>
      ) : (
        <div aria-live="polite" className="min-h-24">
          {status === 'READY' && batchId ? (
            <ReadyPanel batchId={batchId} createdAt={batch.data?.createdAt ?? ''} />
          ) : status === 'FAILED' ? (
            <Alert variant="destructive">
              <AlertCircleIcon aria-hidden />
              <AlertTitle>{t('labels.failed')}</AlertTitle>
            </Alert>
          ) : batch.error ? (
            <ProblemAlert error={batch.error} />
          ) : (
            <div className="space-y-3">
              <p className="flex items-center gap-3 rounded-xl border p-4 text-sm">
                <Spinner className="size-5" />
                {t('labels.preparing', { count: labelTotal })}
              </p>
              {slow && (
                <Alert>
                  <InfoIcon aria-hidden />
                  <AlertTitle>{t('labels.slow')}</AlertTitle>
                </Alert>
              )}
            </div>
          )}
        </div>
      )}

      <DialogFooter className="gap-2">
        {batchId === null ? (
          <>
            <Button
              variant="outline"
              onClick={onClose}
              disabled={requesting}
              className="max-sm:h-11"
            >
              {t('ui:actions.cancel')}
            </Button>
            <Button
              onClick={() => void request()}
              disabled={requesting}
              aria-busy={requesting || undefined}
              className="max-sm:h-11"
            >
              {requesting ? <Spinner /> : <PrinterIcon aria-hidden />}
              {t('labels.prepare')}
            </Button>
          </>
        ) : status === 'FAILED' || (batch.error && !batch.data) ? (
          <>
            <Button variant="outline" onClick={onClose} className="max-sm:h-11">
              {t('labels.close')}
            </Button>
            <Button onClick={retry} className="max-sm:h-11">
              <RotateCcwIcon aria-hidden />
              {t('labels.retry')}
            </Button>
          </>
        ) : (
          <Button variant="outline" onClick={onClose} className="max-sm:h-11">
            {t('labels.close')}
          </Button>
        )}
      </DialogFooter>
    </>
  );
}

/**
 * Lot prêt : le PDF est lu une fois par l'API (jeton dans l'en-tête, jamais dans l'adresse) puis
 * servi depuis la mémoire du navigateur. « Imprimer » passe par un cadre caché (pas de fenêtre
 * surgissante bloquée) ; sous 768 px, « Ouvrir le PDF » le remplace.
 */
function ReadyPanel({ batchId, createdAt }: { batchId: string; createdAt: string }) {
  const { t } = useTranslation('portal');
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const frame = useRef<HTMLIFrameElement | null>(null);
  const filename = `bordereaux-${createdAt.slice(0, 10) || 'droppex'}.pdf`;

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    labelsPdf(batchId)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught);
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [batchId]);

  const print = () => {
    if (!url) return;
    frame.current?.remove();
    const iframe = document.createElement('iframe');
    iframe.className = 'sr-only';
    iframe.setAttribute('aria-hidden', 'true');
    iframe.tabIndex = -1;
    iframe.src = url;
    iframe.onload = () => iframe.contentWindow?.print();
    document.body.appendChild(iframe);
    frame.current = iframe;
  };
  useEffect(() => () => frame.current?.remove(), []);

  if (error) return <ProblemAlert error={error} />;
  return (
    <div className="space-y-4">
      <p className="flex items-center gap-2 text-sm font-medium">
        <CheckCircle2Icon className="size-5 text-brand-600" aria-hidden />
        {t('labels.ready')}
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button onClick={print} disabled={!url} className="hidden flex-1 md:inline-flex">
          {url ? <PrinterIcon aria-hidden /> : <Spinner />}
          {t('labels.print')}
        </Button>
        <Button
          asChild
          className={cn('h-11 flex-1 md:hidden', !url && 'pointer-events-none opacity-50')}
        >
          <a href={url ?? undefined} target="_blank" rel="noopener" aria-disabled={!url}>
            <ExternalLinkIcon aria-hidden />
            {t('labels.open')}
          </a>
        </Button>
        <Button
          asChild
          variant="outline"
          className={cn('max-md:h-11 flex-1', !url && 'pointer-events-none opacity-50')}
        >
          <a href={url ?? undefined} download={filename} aria-disabled={!url}>
            <DownloadIcon aria-hidden />
            {t('labels.download')}
          </a>
        </Button>
      </div>
    </div>
  );
}

/** Mini schéma de la feuille A4 : 1, 2 ou 4 cases */
function sheetIcon(rows: number, cols: number) {
  function SheetIcon({ className }: { className?: string }) {
    const w = 12 / cols;
    const h = 16 / rows;
    return (
      <svg viewBox="0 0 16 20" fill="none" className={className} aria-hidden>
        <rect x="1" y="1" width="14" height="18" rx="1.5" stroke="currentColor" strokeWidth="1.2" />
        {Array.from({ length: rows * cols }, (_, i) => (
          <rect
            key={i}
            x={2 + (i % cols) * w + 0.4}
            y={2 + Math.floor(i / cols) * h + 0.4}
            width={w - 0.8}
            height={h - 0.8}
            rx="0.6"
            fill="currentColor"
            opacity="0.35"
          />
        ))}
      </svg>
    );
  }
  return SheetIcon;
}

const SHEET_ICONS: Record<LabelFormat, RadioCardOption<LabelFormat>['icon']> = {
  A4: sheetIcon(1, 1),
  A4_ECO_2: sheetIcon(2, 1),
  A4_ECO_4: sheetIcon(2, 2),
};
