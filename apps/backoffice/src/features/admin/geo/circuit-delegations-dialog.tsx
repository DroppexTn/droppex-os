import {
  circuitsSetDelegations,
  useCircuitsDelegations,
  useCircuitsList,
  useGeoDelegationsOf,
  useGeoGovernorates,
  type Circuit,
  type Delegation,
} from '@droppex/api-client';
import { Button } from '@droppex/ui/components/button';
import { Checkbox } from '@droppex/ui/components/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@droppex/ui/components/dialog';
import { Input } from '@droppex/ui/components/input';
import { Skeleton } from '@droppex/ui/components/skeleton';
import { cn } from '@droppex/ui/lib/utils';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowRightLeftIcon,
  CheckCheckIcon,
  LockIcon,
  MapPinPlusIcon,
  SearchIcon,
} from 'lucide-react';
import { useId, useMemo, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { API_PATHS, invalidatePaths } from '@/shared/api/invalidate';
import { Combobox } from '@/shared/components/combobox';
import { Field } from '@/shared/components/field';
import { ProblemAlert } from '@/shared/components/states';
import { SubmitButton } from '@/shared/components/submit-button';
import { useFormErrorFocus } from '@/shared/forms/focus-first-error';
import { useBranchLookup } from '@/shared/hooks/use-branches';

interface CircuitDelegationsDialogProps {
  open: boolean;
  circuit: Circuit;
  onClose: () => void;
}

/**
 * Ajout de délégations à un circuit (`PUT /circuits/{id}/delegations`, `ops.circuits` Édition,
 * décision n° 65) : choix par gouvernorat, sans restriction de gouvernorat. Une délégation d'un autre
 * circuit du périmètre y est déplacée ; celle d'un circuit d'une agence hors périmètre ne se prend
 * pas (le serveur le refuse aussi).
 */
export function CircuitDelegationsDialog({
  open,
  circuit,
  onClose,
}: CircuitDelegationsDialogProps) {
  const { t } = useTranslation('geo');
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {t('circuits.delegations.picker.title', { code: circuit.code })}
          </DialogTitle>
          <DialogDescription>{t('circuits.delegations.picker.description')}</DialogDescription>
        </DialogHeader>
        {open && (
          <Picker key={`${circuit.id}-${circuit.version}`} circuit={circuit} onClose={onClose} />
        )}
      </DialogContent>
    </Dialog>
  );
}

type RowState =
  | { kind: 'free' }
  | { kind: 'here' }
  | { kind: 'move'; code: string | null }
  | { kind: 'foreign'; branch: string };

function Picker({ circuit, onClose }: Omit<CircuitDelegationsDialogProps, 'open'>) {
  const { t } = useTranslation('geo');
  const queryClient = useQueryClient();
  const listId = useId();
  const { formRef, focusFirstError } = useFormErrorFocus();
  const governorates = useGeoGovernorates({ query: { staleTime: 10 * 60_000 } });
  const current = useCircuitsDelegations(circuit.id, { query: { staleTime: 30_000 } });
  // Circuits actifs du périmètre : une délégation qui en vient peut être déplacée
  const circuits = useCircuitsList(undefined, { query: { staleTime: 60_000 } });
  const branchOf = useBranchLookup();

  // Gouvernorat proposé : celui qui revient le plus dans les délégations du circuit
  const suggested = useMemo(() => {
    const counts = new Map<string, number>();
    for (const d of current.data ?? []) {
      counts.set(d.governorateCode, (counts.get(d.governorateCode) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  }, [current.data]);
  const [chosen, setChosen] = useState<string | null>(null);
  const governorate = chosen ?? suggested;
  const delegations = useGeoDelegationsOf(governorate ?? '', {
    query: { enabled: Boolean(governorate), staleTime: 60_000 },
  });
  const [filter, setFilter] = useState('');
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState<unknown>(null);
  const [pending, setPending] = useState(false);

  const scopeCircuits = useMemo(
    () => new Map((circuits.data ?? []).map((c) => [c.id, c])),
    [circuits.data],
  );
  const stateOf = (d: Delegation): RowState => {
    if (!d.defaultCircuitId) return { kind: 'free' };
    if (d.defaultCircuitId === circuit.id) return { kind: 'here' };
    const other = scopeCircuits.get(d.defaultCircuitId);
    if (other) return { kind: 'move', code: other.code };
    // Circuit hors de la liste du périmètre : agence lue sur la délégation
    return { kind: 'foreign', branch: branchOf(d.branchId)?.name ?? '—' };
  };

  const needle = filter.trim().toLocaleLowerCase();
  const rows = (delegations.data ?? []).filter(
    (d) => !needle || d.name.toLocaleLowerCase().includes(needle),
  );
  const freeRows = rows.filter((d) => stateOf(d).kind === 'free');
  const selectedRows = [...selected];
  const moving = (delegations.data ?? []).filter(
    (d) => selected.has(d.id) && stateOf(d).kind === 'move',
  ).length;

  const toggle = (id: string, checked: boolean) =>
    setSelected((previous) => {
      const next = new Set(previous);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (selected.size === 0 || !current.data) return;
    setError(null);
    setPending(true);
    try {
      await circuitsSetDelegations(circuit.id, {
        version: circuit.version,
        delegationIds: [...current.data.map((d) => d.id), ...selectedRows],
      });
      await invalidatePaths(queryClient, API_PATHS.circuits, API_PATHS.delegations);
      toast.success(
        t('circuits.delegations.picker.saved', { count: selected.size, code: circuit.code }),
      );
      onClose();
    } catch (caught) {
      setError(caught);
      focusFirstError();
    } finally {
      setPending(false);
    }
  };

  const governorateName = governorates.data?.find((g) => g.code === governorate)?.name ?? '';

  return (
    <form ref={formRef} onSubmit={(event) => void submit(event)} noValidate className="space-y-4">
      {error !== null && (
        <ProblemAlert
          error={error}
          onReload={() => {
            void invalidatePaths(queryClient, API_PATHS.circuits, API_PATHS.delegations);
            onClose();
          }}
        />
      )}
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Field label={t('circuits.delegations.picker.governorate')}>
          {(control) => (
            <Combobox
              control={control}
              value={governorate}
              onChange={(value) => {
                setChosen(value);
                setFilter('');
              }}
              options={(governorates.data ?? []).map((g) => ({
                value: g.code,
                label: g.name,
                hint: t('delegations.count', { count: g.delegationCount }),
                keywords: [g.code],
              }))}
              placeholder={t('circuits.delegations.picker.chooseGovernorate')}
              searchPlaceholder={t('circuits.delegations.picker.chooseGovernorate')}
              emptyLabel={t('ui:noResults')}
            />
          )}
        </Field>
        <Field label={t('circuits.delegations.picker.filter')}>
          {(control) => (
            <div className="relative">
              <SearchIcon
                className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <Input
                {...control}
                type="search"
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                disabled={!governorate}
                aria-controls={listId}
                className="ps-9"
              />
            </div>
          )}
        </Field>
      </div>

      <div className="flex min-h-9 flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {t('circuits.delegations.picker.selected', { count: selected.size })}
        </p>
        {freeRows.length > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="max-md:h-11"
            onClick={() =>
              setSelected((previous) => new Set([...previous, ...freeRows.map((d) => d.id)]))
            }
          >
            <CheckCheckIcon aria-hidden />
            {t('circuits.delegations.picker.selectFree')}
          </Button>
        )}
      </div>

      <div className="rounded-xl border">
        {!governorate ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            {t('circuits.delegations.picker.pickGovernorateFirst')}
          </p>
        ) : delegations.isPending || circuits.isPending ? (
          <div className="space-y-2 p-3">
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-11 rounded-lg" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            {needle
              ? t('circuits.delegations.picker.noMatch', { query: filter.trim() })
              : t('circuits.delegations.picker.noneInGovernorate')}
          </p>
        ) : (
          <ul
            id={listId}
            aria-label={t('circuits.delegations.picker.list', { name: governorateName })}
            className="max-h-[45dvh] divide-y overflow-y-auto overscroll-contain"
          >
            {rows.map((d) => (
              <DelegationRow
                key={d.id}
                delegation={d}
                state={stateOf(d)}
                checked={selected.has(d.id)}
                onToggle={toggle}
              />
            ))}
          </ul>
        )}
      </div>

      {moving > 0 && (
        <p className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-sm text-warning">
          <ArrowRightLeftIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
          {t('circuits.delegations.picker.moveWarning', { count: moving })}
        </p>
      )}

      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose}>
          {t('ui:actions.cancel')}
        </Button>
        <SubmitButton
          pending={pending}
          pendingLabel={t('ui:actions.saving')}
          icon={<MapPinPlusIcon aria-hidden />}
          disabled={selected.size === 0 || !current.data}
        >
          {selected.size > 0
            ? t('circuits.delegations.picker.submit', { count: selected.size })
            : t('circuits.delegations.add')}
        </SubmitButton>
      </DialogFooter>
    </form>
  );
}

function DelegationRow({
  delegation,
  state,
  checked,
  onToggle,
}: {
  delegation: Delegation;
  state: RowState;
  checked: boolean;
  onToggle: (id: string, checked: boolean) => void;
}) {
  const { t } = useTranslation('geo');
  const id = useId();
  const locked = state.kind === 'here' || state.kind === 'foreign';
  const status =
    state.kind === 'free'
      ? t('circuits.delegations.picker.free')
      : state.kind === 'here'
        ? t('circuits.delegations.picker.inThisCircuit')
        : state.kind === 'move'
          ? state.code
            ? t('circuits.delegations.picker.inOtherCircuit', { code: state.code })
            : t('circuits.delegations.picker.inUnlistedCircuit')
          : t('circuits.delegations.picker.foreign', { branch: state.branch });
  return (
    <li>
      <label
        htmlFor={id}
        className={cn(
          'flex min-h-11 items-center gap-3 px-4 py-2.5 transition-colors duration-150',
          locked ? 'cursor-not-allowed opacity-70' : 'cursor-pointer hover:bg-muted/50',
          checked && 'bg-brand-50/70 dark:bg-brand-500/10',
        )}
      >
        <Checkbox
          id={id}
          checked={state.kind === 'here' || checked}
          disabled={locked}
          onCheckedChange={(value) => onToggle(delegation.id, value === true)}
          aria-describedby={`${id}-status`}
        />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
          <span className="min-w-0 truncate text-sm font-medium">{delegation.name}</span>
          <span
            id={`${id}-status`}
            className={cn(
              'inline-flex shrink-0 items-center gap-1 text-xs',
              state.kind === 'move' ? 'text-warning' : 'text-muted-foreground',
            )}
          >
            {state.kind === 'foreign' && <LockIcon className="size-3" aria-hidden />}
            {state.kind === 'move' && <ArrowRightLeftIcon className="size-3" aria-hidden />}
            {status}
          </span>
        </span>
      </label>
    </li>
  );
}
