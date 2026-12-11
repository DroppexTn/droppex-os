import type { BranchKind, CircuitZone, DeliveryDelay } from '@droppex/api-client';
import { cn } from '@droppex/ui/lib/utils';
import { ArchiveIcon, Building2Icon, WarehouseIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { StatusPill } from '@/shared/components/status-pill';
import { formatCoordinates } from '@/shared/format';
import { formatDeliveryDelay } from './delivery-delay';
import { ISO_WEEKDAYS, weekdayName } from './geo-forms';

export function BranchKindPill({ kind }: { kind: BranchKind }) {
  const { t } = useTranslation('geo');
  return kind === 'HUB' ? (
    <StatusPill tone="brand" icon={<WarehouseIcon aria-hidden />}>
      {t('branches.kind.HUB')}
    </StatusPill>
  ) : (
    <StatusPill tone="neutral" icon={<Building2Icon aria-hidden />}>
      {t('branches.kind.AGENCY')}
    </StatusPill>
  );
}

/** Zone A, B ou C d'un circuit ; aucune description inventée (question n° 35) */
export function CircuitZonePill({ zone }: { zone: CircuitZone }) {
  const { t } = useTranslation('geo');
  return <StatusPill tone="info">{t('circuits.zone', { zone })}</StatusPill>;
}

export function ArchivedPill() {
  const { t } = useTranslation('geo');
  return (
    <StatusPill tone="neutral" icon={<ArchiveIcon aria-hidden />}>
      {t('archived')}
    </StatusPill>
  );
}

/** Délai de livraison dans la langue de l'écran (décision n° 64) */
export function DeliveryDelayText({ delivery }: { delivery: DeliveryDelay }) {
  const { t, i18n } = useTranslation('geo');
  const unknown = delivery.kind === 'UNDEFINED' || delivery.kind === 'OUT_OF_ZONE';
  return (
    <span className={cn('text-sm', unknown && 'text-muted-foreground')}>
      {formatDeliveryDelay(t, delivery, i18n.language)}
    </span>
  );
}

/** Jours de passage d'un circuit, lundi à dimanche */
export function OpenDays({ days }: { days: number[] }) {
  const { i18n, t } = useTranslation('geo');
  const open = new Set(days);
  const names = ISO_WEEKDAYS.filter((d) => open.has(d)).map((d) =>
    weekdayName(d, i18n.language, 'long'),
  );
  return (
    <span className="inline-flex gap-1">
      <span className="sr-only">{names.length > 0 ? names.join(', ') : t('circuits.noDays')}</span>
      {ISO_WEEKDAYS.map((day) => (
        <span
          key={day}
          aria-hidden
          className={cn(
            'flex size-6 items-center justify-center rounded-md text-[11px] font-semibold uppercase',
            open.has(day)
              ? 'bg-primary text-primary-foreground'
              : 'bg-muted text-muted-foreground/70',
          )}
        >
          {weekdayName(day, i18n.language, 'narrow')}
        </span>
      ))}
    </span>
  );
}

export function Coordinates({ lat, lng }: { lat: number | null; lng: number | null }) {
  const text = formatCoordinates(lat, lng);
  if (!text) return <span className="text-muted-foreground">—</span>;
  return (
    <bdi dir="ltr" className="font-mono text-xs tabular-nums">
      {text}
    </bdi>
  );
}
