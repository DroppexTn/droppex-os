import {
  useParcelsFind,
  useParcelsFormData,
  useParcelsTimeline,
  type ParcelTimelineEntry,
} from '@droppex/api-client';
import { formatAmount, formatDateTime, type Language } from '@droppex/i18n';
import { Badge } from '@droppex/ui/components/badge';
import { Button } from '@droppex/ui/components/button';
import { CheckIcon, PencilIcon, PrinterIcon, Trash2Icon, XIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import { useMe } from '@/shared/auth/use-me';
import { ActionsMenu } from '@/shared/components/actions-menu';
import { Hint } from '@/shared/components/hint';
import { PageHeader } from '@/shared/components/page-header';
import { DetailSkeleton, ErrorState } from '@/shared/components/states';
import { formatPhone } from '@/shared/format';
import { useGeoNames } from '@/shared/geo-names';
import { Forbidden } from '@/shared/permissions/guards';
import { FEATURES, hasLevel } from '@/shared/permissions/permissions';
import { useCan } from '@/shared/permissions/use-can';
import type { LabelTarget } from '@/shared/labels/labels';
import { PrintLabelsDialog } from '@/shared/labels/print-labels-dialog';
import { DeleteParcelDialog, type DeletableParcel } from './delete-parcel-dialog';
import { goodsTypeName, serviceLabel } from '@/shared/parcels';
import { ParcelRef, ParcelSizePill, ParcelStatePill } from './parcels-common';

/** Entrée de la fiche : l'écran avec `parcels` Lecture, le refus sinon (DAT §10). */
export function ParcelDetailRoute() {
  const me = useMe();
  if (hasLevel(me.permissions, FEATURES.parcels, 'READ')) return <ParcelDetailPage />;
  return <Forbidden feature={FEATURES.parcels} level="READ" />;
}

/**
 * Fiche d'un colis (DS-03 §5.2) : destinataire, expédition et frais, cartons S…-n/N, échange E…
 * avec son statut, frise chronologique. Actions « Modifier » et « Supprimer » sur un brouillon
 * EXCR avec Édition seulement (décision n° 67 : suppression douce).
 */
export function ParcelDetailPage() {
  const { ref = '' } = useParams();
  const { t, i18n } = useTranslation('portal');
  const lang = i18n.language as Language;
  const navigate = useNavigate();
  const canWrite = useCan(FEATURES.parcels, 'WRITE');
  const parcel = useParcelsFind(ref);
  const timeline = useParcelsTimeline(ref);
  const formData = useParcelsFormData();
  const geo = useGeoNames(parcel.data ? [parcel.data.governorateId] : []);
  const [deleting, setDeleting] = useState<DeletableParcel | null>(null);
  // Bordereau (DS-03 §8 : réimpression à tout moment ; décision n° 120 : `labels` Édition)
  const canPrint = useCan(FEATURES.labels, 'WRITE');
  const [printing, setPrinting] = useState<readonly LabelTarget[] | null>(null);

  if (parcel.isPending) return <DetailSkeleton />;
  if (parcel.error || !parcel.data)
    return <ErrorState error={parcel.error} onRetry={() => void parcel.refetch()} />;
  const data = parcel.data;
  const editable = data.state === 'EXCR' && canWrite;
  const goodsType = formData.data?.goodsTypes.find((g) => g.id === data.goodsTypeId);
  const shop = formData.data?.subAccounts.find((s) => s.id === data.subAccountId);

  return (
    <div className="space-y-6">
      <PageHeader
        title={<ParcelRef value={data.ref} />}
        documentTitle={data.ref}
        description={t('parcels.detail.description', { name: data.recipientName })}
        breadcrumbs={[{ label: t('nav:parcels'), to: '/parcels' }, { label: data.ref }]}
        badges={
          <>
            <ParcelStatePill state={data.state} />
            <ParcelSizePill size={data.size} />
          </>
        }
        inlineActions
        actions={
          (editable || canPrint) && (
            <>
              {canPrint && (
                <Hint label={t('parcels.printAction', { ref: data.ref })}>
                  <Button
                    variant="outline"
                    className="max-md:h-11"
                    onClick={() =>
                      setPrinting([
                        {
                          id: data.id,
                          ref: data.ref,
                          cartonsCount: data.cartonsCount,
                          service: data.service,
                        },
                      ])
                    }
                  >
                    <PrinterIcon aria-hidden />
                    <span className="max-sm:sr-only">
                      {t('parcels.printAction', { ref: data.ref })}
                    </span>
                  </Button>
                </Hint>
              )}
              {editable && (
                <ActionsMenu
                  label={t('parcels.detail.actionsLabel', { ref: data.ref })}
                  name={data.ref}
                  groups={[
                    [
                      {
                        key: 'edit',
                        icon: PencilIcon,
                        label: t('parcels.editAction', { ref: data.ref }),
                        hint: t('parcels.detail.editHint'),
                        onSelect: () => void navigate(`/parcels/${data.ref}/edit`),
                      },
                    ],
                    [
                      {
                        key: 'delete',
                        icon: Trash2Icon,
                        label: t('parcels.deleteAction', { ref: data.ref }),
                        hint: t('parcels.detail.deleteHint'),
                        destructive: true,
                        onSelect: () =>
                          setDeleting({
                            ref: data.ref,
                            recipientName: data.recipientName,
                            version: data.version,
                          }),
                      },
                    ],
                  ]}
                />
              )}
            </>
          )
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title={t('parcels.detail.recipient')}>
          <Row label={t('parcels.form.recipientName')}>{data.recipientName}</Row>
          <Row label={t('parcels.form.phone1')}>
            <span dir="ltr">{formatPhone(data.phone1)}</span>
          </Row>
          {data.phone2 && (
            <Row label={t('parcels.form.phone2')}>
              <span dir="ltr">{formatPhone(data.phone2)}</span>
            </Row>
          )}
          <Row label={t('geo:picker.governorate')}>{geo.governorateName(data.governorateId)}</Row>
          <Row label={t('geo:picker.delegation')}>{geo.delegationName(data.delegationId)}</Row>
          <Row label={t('parcels.form.addressNote')}>{data.addressNote}</Row>
        </Card>

        <Card title={t('parcels.detail.shipment')}>
          <Row label={t('parcels.form.service')}>{serviceLabel((k) => t(k), data.service)}</Row>
          <Row label={t('parcels.form.goodsType')}>{goodsTypeName(goodsType, i18n.language)}</Row>
          <Row label={t('parcels.form.cartonsCount')}>
            {data.cartonsCount === 1 ? (
              '1'
            ) : (
              <span className="space-x-1">
                {data.cartons.map((carton) => (
                  <Badge key={carton.ref} variant="outline" className="font-mono">
                    {carton.ref}
                  </Badge>
                ))}
              </span>
            )}
          </Row>
          {shop && <Row label={t('parcels.form.shop')}>{shop.businessName}</Row>}
          {data.orderId && <Row label={t('parcels.form.orderId')}>{data.orderId}</Row>}
          {data.openingAllowed !== null && (
            <Row label={t('parcels.form.openingAllowed')}>
              <BoolMark value={data.openingAllowed} />
            </Row>
          )}
          {data.fragile && (
            <Row label={t('parcels.form.fragile')}>
              <BoolMark value />
            </Row>
          )}
          {data.timeSlot && (
            <Row label={t('parcels.form.timeSlot')}>
              {t(`parcels.form.timeSlots.${data.timeSlot}`)}
            </Row>
          )}
          {data.remark && <Row label={t('parcels.form.remark')}>{data.remark}</Row>}
          <Row label={t('parcels.detail.printedAt')}>
            {data.labelPrintedAt ? (
              t('parcels.printedHint', {
                date: formatDateTime(new Date(data.labelPrintedAt), lang),
                count: data.labelPrintCount,
              })
            ) : (
              <span className="text-muted-foreground">{t('parcels.detail.notPrinted')}</span>
            )}
          </Row>
        </Card>

        <Card title={t('parcels.detail.amounts')}>
          <Row label={t('parcels.form.cod')}>
            <span className="font-semibold tabular-nums">
              {formatAmount(data.codMillimes, lang)}
            </span>
          </Row>
          <Row label={t('parcels.detail.deliveryFee')}>
            <span className="tabular-nums">{formatAmount(data.deliveryFeeMillimes, lang)}</span>
          </Row>
          <Row label={t('parcels.form.insurance')}>
            {data.insurance && data.insuranceFeeMillimes !== null ? (
              <span className="tabular-nums">{formatAmount(data.insuranceFeeMillimes, lang)}</span>
            ) : (
              <BoolMark value={false} />
            )}
          </Row>
        </Card>

        {data.exchange && (
          <Card title={t('parcels.detail.exchange')}>
            <Row label={t('parcels.detail.exchangeRef')}>
              <ParcelRef value={data.exchange.ref} />
            </Row>
            <Row label={t('parcels.form.exchangeDescription')}>{data.exchange.description}</Row>
            <Row label={t('parcels.detail.exchangeStatus')}>
              {t(`parcels.exchangeStatuses.${data.exchange.status}`)}
            </Row>
          </Card>
        )}

        <Card title={t('parcels.detail.timeline')} className={data.exchange ? '' : 'lg:col-span-2'}>
          {timeline.isPending ? (
            <p className="text-sm text-muted-foreground">{t('ui:loading')}</p>
          ) : timeline.error ? (
            <ErrorState error={timeline.error} onRetry={() => void timeline.refetch()} />
          ) : (
            <ol className="space-y-3">
              {(timeline.data ?? []).map((entry, index) => (
                <TimelineItem key={index} entry={entry} lang={lang} />
              ))}
            </ol>
          )}
        </Card>
      </div>

      <DeleteParcelDialog
        parcel={deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        onDeleted={() => void navigate('/parcels')}
      />
      <PrintLabelsDialog parcels={printing} onOpenChange={(open) => !open && setPrinting(null)} />
    </div>
  );
}

function Card({
  title,
  className,
  children,
}: {
  title: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`space-y-3 rounded-2xl border bg-card p-5 shadow-xs ${className ?? ''}`}>
      <h2 className="text-sm font-semibold">{title}</h2>
      <dl className="space-y-2">{children}</dl>
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 text-sm">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-end break-words">{children}</dd>
    </div>
  );
}

/** Oui / non lisible (jamais une case morte) */
function BoolMark({ value }: { value: boolean }) {
  const { t } = useTranslation('portal');
  return value ? (
    <span className="inline-flex items-center gap-1">
      <CheckIcon className="size-4 text-brand-600" aria-hidden />
      {t('parcels.detail.yes')}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-muted-foreground">
      <XIcon className="size-4" aria-hidden />
      {t('parcels.detail.no')}
    </span>
  );
}

/** Étape de la frise : événement, états et moment (heure de Tunis) */
function TimelineItem({ entry, lang }: { entry: ParcelTimelineEntry; lang: Language }) {
  const { t } = useTranslation('portal');
  return (
    <li className="flex items-start gap-3">
      <span className="mt-1.5 size-2 shrink-0 rounded-full bg-brand-500" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">
          {t(`parcels.timeline.${entry.eventType}`)}
          {entry.eventType === 'CREATED' && (
            <>
              {' '}
              <Badge variant="secondary" className="ms-1 font-mono">
                {entry.toState}
              </Badge>
            </>
          )}
        </p>
        <p className="text-xs text-muted-foreground">
          {formatDateTime(new Date(entry.occurredAt), lang)}
        </p>
      </div>
    </li>
  );
}
