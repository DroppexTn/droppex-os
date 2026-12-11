import type { BranchKind, Circuit, CircuitZone } from '@droppex/api-client';
import { cn } from '@droppex/ui/lib/utils';
import { ArchiveIcon, Building2Icon, RouteOffIcon, WarehouseIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Hint } from '@/shared/components/hint';
import { StatusPill } from '@/shared/components/status-pill';
import { formatCoordinates } from '@/shared/format';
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

/** Zone A, B ou C d'un circuit, qui porte le délai (DS-02 §2.1, décision n° 65) ; description en infobulle */
export function CircuitZonePill({ zone }: { zone: CircuitZone }) {
  const { t } = useTranslation('geo');
  return (
    <Hint label={t(`circuits.zoneHelp.${zone}`)}>
      <span className="inline-flex cursor-default">
        <StatusPill tone="info">{t('circuits.zone', { zone })}</StatusPill>
      </span>
    </Hint>
  );
}

/** Zone et sa description du cahier DS-02 §2.1 (type de desserte, délai, fréquence) */
export function CircuitZoneSummary({ zone }: { zone: CircuitZone }) {
  const { t } = useTranslation('geo');
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
      <StatusPill tone="info">{t('circuits.zone', { zone })}</StatusPill>
      <span className="text-sm text-muted-foreground">{t(`circuits.zoneHelp.${zone}`)}</span>
    </span>
  );
}

/**
 * Circuit d'une délégation (décision n° 65) : code (lien vers la fiche) et zone, « Sans circuit »,
 * ou « Défini » sans le droit de lire les circuits.
 */
export function DelegationCircuit({
  circuitId,
  circuit,
  canRead,
}: {
  circuitId: string | null;
  circuit: Circuit | undefined;
  canRead: boolean;
}) {
  const { t } = useTranslation('geo');
  if (!circuitId) {
    return (
      <span className="inline-flex items-center gap-1.5 text-muted-foreground">
        <RouteOffIcon className="size-3.5" aria-hidden />
        {t('delegations.noCircuit')}
      </span>
    );
  }
  if (!canRead) {
    return (
      <Hint label={t('delegations.circuitHidden')}>
        <span className="cursor-default text-muted-foreground">{t('delegations.circuitSet')}</span>
      </Hint>
    );
  }
  if (!circuit) {
    return <span className="text-muted-foreground">{t('delegations.unlistedCircuit')}</span>;
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Link
        to={`/circuits/${circuit.id}`}
        className="rounded-sm font-mono text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        aria-label={t('circuits.open', { code: circuit.code })}
      >
        {circuit.code}
      </Link>
      <CircuitZonePill zone={circuit.zone} />
    </span>
  );
}

export function ArchivedPill() {
  const { t } = useTranslation('geo');
  return (
    <StatusPill tone="neutral" icon={<ArchiveIcon aria-hidden />}>
      {t('archived')}
    </StatusPill>
  );
}

/** Jours de passage d'un circuit, lundi à dimanche : une lettre par jour, nom du jour en infobulle */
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
        <Hint
          key={day}
          label={t(open.has(day) ? 'circuits.dayOpen' : 'circuits.dayClosed', {
            day: weekdayName(day, i18n.language, 'long'),
          })}
        >
          <span
            aria-hidden
            className={cn(
              'flex size-6 cursor-default items-center justify-center rounded-md text-[11px] font-semibold uppercase',
              open.has(day)
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted text-muted-foreground/70',
            )}
          >
            {weekdayName(day, i18n.language, 'narrow')}
          </span>
        </Hint>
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
