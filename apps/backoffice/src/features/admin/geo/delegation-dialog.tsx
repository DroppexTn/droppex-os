import {
  geoSetDelegationCircuit,
  geoUpdateDelegation,
  type Circuit,
  type Delegation,
} from '@droppex/api-client';
import {
  GeoUpdateDelegationBody,
  geoUpdateDelegationBodyNameMax as NAME_MAX,
  geoUpdateDelegationBodyNameMin as NAME_MIN,
} from '@droppex/api-client/zod';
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
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowUpRightIcon, RouteIcon, SaveIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import { API_PATHS, invalidatePaths } from '@/shared/api/invalidate';
import { CodeText } from '@/shared/components/code-text';
import { Combobox } from '@/shared/components/combobox';
import { Field } from '@/shared/components/field';
import { ProblemAlert } from '@/shared/components/states';
import { SubmitButton } from '@/shared/components/submit-button';
import { applyServerFieldErrors } from '@/shared/errors';
import { useFormErrorFocus } from '@/shared/forms/focus-first-error';
import { trimmed } from '@/shared/forms/trimmed';
import { useBranchLookup } from '@/shared/hooks/use-branches';
import { coordinateInput, coordinateText } from './geo-forms';
import { CircuitZonePill } from './geo-display';

type UpdateBody = Parameters<typeof geoUpdateDelegation>[1];

const DelegationSchema = z.object({
  name: trimmed(z.string().min(NAME_MIN).max(NAME_MAX)),
  centerLat: coordinateInput(GeoUpdateDelegationBody.shape.centerLat),
  centerLng: coordinateInput(GeoUpdateDelegationBody.shape.centerLng),
  circuitId: z.string().nullable(),
});
type DelegationInput = z.input<typeof DelegationSchema>;
type DelegationOutput = z.output<typeof DelegationSchema>;
const FIELDS = ['name', 'centerLat', 'centerLng', 'circuitId'] as const;

interface DelegationDialogProps {
  delegation: Delegation | null;
  onClose: () => void;
  /** Circuits lisibles (droit `ops.circuits` en lecture) ; absent sans ce droit */
  circuits?: Circuit[];
  /** Nom et centre modifiables (`geo.referential` Validation) */
  canEditDetails: boolean;
  /** Circuit modifiable (`ops.circuits` Édition, décision n° 66) */
  canChangeCircuit: boolean;
}

/**
 * Modification d'une délégation : nom (décision n° 64) et centre GPS (`PATCH /geo/delegations/{id}`,
 * `geo.referential` Validation) ; circuit existant choisi directement (`PUT …/circuit`,
 * `ops.circuits` Édition, décision n° 66). Le circuit est le seul lien vers l'agence et porte le
 * délai par sa zone (décision n° 65).
 */
export function DelegationDialog({ delegation, onClose, ...rest }: DelegationDialogProps) {
  const { t } = useTranslation('geo');
  return (
    <Dialog open={delegation !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        {delegation && (
          <>
            <DialogHeader>
              <DialogTitle>{t('delegations.edit.title', { name: delegation.name })}</DialogTitle>
              <DialogDescription>{t('delegations.edit.description')}</DialogDescription>
            </DialogHeader>
            <DelegationForm
              key={`${delegation.id}-${delegation.version}`}
              delegation={delegation}
              onClose={onClose}
              {...rest}
            />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-t pt-4 first:border-t-0 first:pt-0">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
}

/** Circuit et agence de la délégation, en lecture seule (sans le droit, ou circuit hors périmètre) */
function CircuitLink({
  delegation,
  circuits,
  note,
}: {
  delegation: Delegation;
  circuits?: Circuit[];
  note?: string;
}) {
  const { t } = useTranslation('geo');
  const branchOf = useBranchLookup();
  const circuit = circuits?.find((c) => c.id === delegation.defaultCircuitId);
  const branch = branchOf(delegation.branchId);
  return (
    <div className="space-y-2 rounded-xl border bg-muted/40 p-3 text-sm">
      {delegation.defaultCircuitId ? (
        <div className="flex flex-wrap items-center gap-2">
          <RouteIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          {circuit ? (
            <>
              <span className="font-medium">
                {t('delegations.form.circuitValue', { code: circuit.code, name: circuit.name })}
              </span>
              <CircuitZonePill zone={circuit.zone} />
            </>
          ) : (
            <span className="font-medium">
              {circuits ? t('delegations.unlistedCircuit') : t('delegations.circuitSet')}
            </span>
          )}
        </div>
      ) : (
        <p className="text-muted-foreground">{t('delegations.form.noCircuitHelp')}</p>
      )}
      {branch && (
        <p className="text-muted-foreground">
          {t('delegations.form.branchValue', { name: branch.name })}{' '}
          <CodeText className="text-xs">{branch.code}</CodeText>
        </p>
      )}
      <p className="text-xs text-muted-foreground">{note ?? t('delegations.form.circuitHelp')}</p>
      {circuit && <CircuitPageLink circuit={circuit} />}
    </div>
  );
}

function CircuitPageLink({ circuit }: { circuit: Circuit }) {
  const { t } = useTranslation('geo');
  return (
    <Link
      to={`/circuits/${circuit.id}`}
      className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline md:min-h-0"
    >
      {t('circuits.open', { code: circuit.code })}
      <ArrowUpRightIcon className="size-3.5 rtl:-scale-x-100" aria-hidden />
    </Link>
  );
}

/** Ce que donne le circuit choisi : agence et zone, ou aucune agence */
function CircuitEffect({ circuit }: { circuit: Circuit | undefined }) {
  const { t } = useTranslation('geo');
  const branchOf = useBranchLookup();
  if (!circuit) {
    return <p className="text-sm text-muted-foreground">{t('delegations.form.noCircuitHelp')}</p>;
  }
  const branch = branchOf(circuit.branchId);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
      {branch && <span>{t('delegations.form.branchValue', { name: branch.name })}</span>}
      <CircuitZonePill zone={circuit.zone} />
      <CircuitPageLink circuit={circuit} />
    </div>
  );
}

function DelegationForm({
  delegation,
  onClose,
  circuits,
  canEditDetails,
  canChangeCircuit,
}: Omit<DelegationDialogProps, 'delegation'> & { delegation: Delegation }) {
  const { t } = useTranslation('geo');
  const queryClient = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const form = useForm<DelegationInput, unknown, DelegationOutput>({
    resolver: zodResolver(DelegationSchema),
    shouldFocusError: false,
    defaultValues: {
      name: delegation.name,
      centerLat: coordinateText(delegation.centerLat),
      centerLng: coordinateText(delegation.centerLng),
      circuitId: delegation.defaultCircuitId,
    },
  });
  const branchOf = useBranchLookup();
  // Circuit actuel hors périmètre (absent des circuits lisibles) : il ne se change pas ici
  const foreignCircuit =
    circuits !== undefined &&
    delegation.defaultCircuitId !== null &&
    !circuits.some((c) => c.id === delegation.defaultCircuitId);
  const pickCircuit = canChangeCircuit && circuits !== undefined && !foreignCircuit;
  const circuitOptions = (circuits ?? [])
    .filter((c) => c.archivedAt === null)
    .map((c) => ({
      value: c.id,
      label: `${c.code} · ${c.name}`,
      hint: t('circuits.zone', { zone: c.zone }),
      group: branchOf(c.branchId)?.name,
      keywords: [c.code, c.name],
    }));
  const chosenId = useWatch({ control: form.control, name: 'circuitId' });
  const chosen = circuits?.find((c) => c.id === chosenId);
  const { formRef, focusFirstError } = useFormErrorFocus();
  const { errors } = form.formState;
  // Dernier état enregistré : si le circuit passe et que le nom est refusé, un nouvel essai
  // repart de la version renvoyée sans renvoyer le circuit
  const [saved, setSaved] = useState({
    version: delegation.version,
    circuitId: delegation.defaultCircuitId,
  });

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    const circuitChanged = pickCircuit && values.circuitId !== saved.circuitId;
    const body: UpdateBody = {
      version: saved.version,
      ...(values.name !== delegation.name && { name: values.name }),
      ...(values.centerLat !== delegation.centerLat && { centerLat: values.centerLat }),
      ...(values.centerLng !== delegation.centerLng && { centerLng: values.centerLng }),
    };
    const detailsChanged = canEditDetails && Object.keys(body).length > 1;
    if (!detailsChanged && !circuitChanged) {
      onClose();
      return;
    }
    try {
      // Circuit d'abord (`ops.circuits`), puis nom et centre avec la version renvoyée
      if (circuitChanged) {
        const updated = await geoSetDelegationCircuit(delegation.id, {
          version: saved.version,
          circuitId: values.circuitId,
        });
        setSaved({ version: updated.version, circuitId: updated.defaultCircuitId });
        body.version = updated.version;
      }
      if (detailsChanged) await geoUpdateDelegation(delegation.id, body);
      await invalidatePaths(queryClient, API_PATHS.delegations, API_PATHS.circuits);
      toast.success(t('delegations.edit.saved', { name: values.name }));
      onClose();
    } catch (caught) {
      // Un circuit déjà enregistré se voit dans la liste derrière la fenêtre
      if (circuitChanged || saved.version !== delegation.version) {
        void invalidatePaths(queryClient, API_PATHS.delegations, API_PATHS.circuits);
      }
      if (!applyServerFieldErrors(t, caught, form.setError, FIELDS)) setError(caught);
      focusFirstError();
    }
  }, focusFirstError);

  return (
    <form
      ref={formRef}
      onSubmit={(event) => void submit(event)}
      noValidate
      className="min-w-0 space-y-4"
    >
      {error !== null && (
        <ProblemAlert
          error={error}
          onReload={() => {
            void invalidatePaths(queryClient, API_PATHS.delegations);
            onClose();
          }}
        />
      )}
      <Section title={t('delegations.form.sectionDelegation')}>
        <Field label={t('delegations.form.name')} required error={errors.name?.message}>
          {(control) => (
            <Input
              {...control}
              {...form.register('name')}
              maxLength={NAME_MAX}
              readOnly={!canEditDetails}
            />
          )}
        </Field>
      </Section>

      <Section title={t('delegations.form.sectionCircuit')}>
        {pickCircuit ? (
          <>
            <Field
              label={t('delegations.form.circuit')}
              help={t('delegations.form.circuitPickHelp')}
              error={errors.circuitId?.message}
            >
              {(control) => (
                <Controller
                  control={form.control}
                  name="circuitId"
                  render={({ field }) => (
                    <Combobox
                      control={control}
                      value={field.value}
                      onChange={field.onChange}
                      allowClear
                      options={circuitOptions}
                      placeholder={t('delegations.noCircuit')}
                      searchPlaceholder={t('delegations.form.circuitSearch')}
                      emptyLabel={t('delegations.form.noCircuitOptions')}
                    />
                  )}
                />
              )}
            </Field>
            <CircuitEffect circuit={chosen} />
          </>
        ) : (
          <CircuitLink
            delegation={delegation}
            circuits={circuits}
            note={
              canChangeCircuit && foreignCircuit ? t('delegations.form.foreignCircuit') : undefined
            }
          />
        )}
      </Section>

      <Section title={t('delegations.form.center')}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('coordinates.lat')} optional error={errors.centerLat?.message}>
            {(control) => (
              <Input
                {...control}
                {...form.register('centerLat')}
                readOnly={!canEditDetails}
                inputMode="decimal"
                dir="ltr"
                placeholder="35.8256"
              />
            )}
          </Field>
          <Field label={t('coordinates.lng')} optional error={errors.centerLng?.message}>
            {(control) => (
              <Input
                {...control}
                {...form.register('centerLng')}
                readOnly={!canEditDetails}
                inputMode="decimal"
                dir="ltr"
                placeholder="10.6084"
              />
            )}
          </Field>
        </div>
      </Section>

      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose}>
          {t('ui:actions.cancel')}
        </Button>
        <SubmitButton
          pending={form.formState.isSubmitting}
          pendingLabel={t('ui:actions.saving')}
          icon={<SaveIcon aria-hidden />}
        >
          {t('ui:actions.save')}
        </SubmitButton>
      </DialogFooter>
    </form>
  );
}
