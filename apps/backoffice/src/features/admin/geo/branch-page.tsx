import { useBranchesGet, useCircuitsList, type Branch } from '@droppex/api-client';
import { Button } from '@droppex/ui/components/button';
import { Building2Icon, PencilIcon, RouteIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { CodeText } from '@/shared/components/code-text';
import { FormSection } from '@/shared/components/form-section';
import { PageHeader } from '@/shared/components/page-header';
import { DetailSkeleton, EmptyState, ErrorState } from '@/shared/components/states';
import { problemCode } from '@/shared/errors';
import { FEATURES } from '@/shared/permissions/permissions';
import { useCan } from '@/shared/permissions/use-can';
import { BranchDialog } from './branch-dialog';
import {
  ArchivedPill,
  BranchKindPill,
  CircuitZonePill,
  Coordinates,
  OpenDays,
} from './geo-display';

/** Fiche d'un hub ou d'une agence, avec ses circuits. */
export function BranchPage() {
  const { t } = useTranslation('geo');
  const { id = '' } = useParams();
  const branch = useBranchesGet(id);

  if (branch.isPending) return <DetailSkeleton />;
  if (branch.error) {
    const code = problemCode(branch.error);
    if (code === 'NOT_FOUND' || code === 'VALIDATION_FAILED' || code === 'BRANCH_NOT_FOUND') {
      return (
        <EmptyState
          icon={Building2Icon}
          className="mt-6"
          title={t('branches.notFound.title')}
          description={t('branches.notFound.description')}
          action={
            <Button asChild variant="outline">
              <Link to="/geo/branches">{t('branches.backToList')}</Link>
            </Button>
          }
        />
      );
    }
    return <ErrorState error={branch.error} onRetry={() => void branch.refetch()} />;
  }
  return <BranchDetail branch={branch.data} />;
}

function BranchDetail({ branch }: { branch: Branch }) {
  const { t } = useTranslation('geo');
  const canEdit = useCan(FEATURES.geoReferential, 'APPROVE');
  const canReadCircuits = useCan(FEATURES.circuits, 'READ');
  const [editing, setEditing] = useState(false);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        title={branch.name}
        documentTitle={branch.name}
        badges={
          <>
            <BranchKindPill kind={branch.kind} />
            {branch.archivedAt && <ArchivedPill />}
          </>
        }
        breadcrumbs={[
          { label: t('nav:groups.referential') },
          { label: t('branches.title'), to: '/geo/branches' },
          { label: branch.name },
        ]}
        actions={
          canEdit && (
            <Button
              variant="outline"
              aria-label={t('branches.edit.action', { name: branch.name })}
              onClick={() => setEditing(true)}
            >
              <PencilIcon aria-hidden />
              {t('ui:actions.edit')}
            </Button>
          )
        }
      />
      <FormSection title={t('branches.details')}>
        <dl className="grid gap-4 sm:grid-cols-2">
          <Detail label={t('branches.columns.code')}>
            <CodeText>{branch.code}</CodeText>
          </Detail>
          <Detail label={t('branches.columns.kind')}>{t(`branches.kind.${branch.kind}`)}</Detail>
          <Detail label={t('branches.columns.address')}>
            {branch.address ?? (
              <span className="text-muted-foreground">{t('branches.noAddress')}</span>
            )}
          </Detail>
          <Detail label={t('coordinates.title')}>
            <Coordinates lat={branch.lat} lng={branch.lng} />
          </Detail>
        </dl>
      </FormSection>
      {canReadCircuits && <BranchCircuits branch={branch} />}
      {canEdit && <BranchDialog open={editing} branch={branch} onClose={() => setEditing(false)} />}
    </div>
  );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {label}
      </dt>
      <dd className="mt-1 text-sm">{children}</dd>
    </div>
  );
}

function BranchCircuits({ branch }: { branch: Branch }) {
  const { t } = useTranslation('geo');
  const circuits = useCircuitsList({ branchId: branch.id }, { query: { staleTime: 60_000 } });
  const manage = (
    <Button asChild variant="outline" size="sm" className="max-md:h-11">
      <Link to={`/circuits?branchId=${branch.id}`}>{t('branches.manageCircuits')}</Link>
    </Button>
  );
  return (
    <FormSection
      title={t('circuits.title')}
      description={t('branches.circuitsHelp')}
      aside={manage}
    >
      {circuits.isPending ? (
        <p className="text-sm text-muted-foreground">{t('ui:loading')}</p>
      ) : circuits.error ? (
        <ErrorState error={circuits.error} onRetry={() => void circuits.refetch()} />
      ) : circuits.data.length === 0 ? (
        <EmptyState
          icon={RouteIcon}
          title={t('circuits.empty.title')}
          description={t('branches.noCircuits')}
        />
      ) : (
        <ul className="divide-y rounded-xl border">
          {circuits.data.map((circuit) => (
            <li
              key={circuit.id}
              className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <span className="min-w-0">
                <CodeText className="text-sm font-semibold">{circuit.code}</CodeText>
                <span className="ms-2 text-sm text-muted-foreground">{circuit.name}</span>
              </span>
              <span className="flex flex-wrap items-center gap-3">
                <CircuitZonePill zone={circuit.zone} />
                <OpenDays days={circuit.openDays} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </FormSection>
  );
}
