import { geoUpdateDelegation, type Circuit, type Delegation } from '@droppex/api-client';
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
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import { API_PATHS, invalidatePaths } from '@/shared/api/invalidate';
import { CodeText } from '@/shared/components/code-text';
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
});
type DelegationInput = z.input<typeof DelegationSchema>;
type DelegationOutput = z.output<typeof DelegationSchema>;
const FIELDS = ['name', 'centerLat', 'centerLng'] as const;

interface DelegationDialogProps {
  delegation: Delegation | null;
  onClose: () => void;
  /** Circuits lisibles (droit `ops.circuits` en lecture) ; absent sans ce droit */
  circuits?: Circuit[];
}

/**
 * Modification d'une délégation (`PATCH /geo/delegations/{id}`, `geo.referential` Validation) :
 * nom (décision n° 64) et centre GPS. Le circuit, seul lien vers l'agence et porteur du délai par
 * sa zone, se choisit depuis la fiche du circuit (décision n° 65) : ici, il est seulement montré.
 */
export function DelegationDialog({ delegation, onClose, circuits }: DelegationDialogProps) {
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
              circuits={circuits}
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

/** Circuit et agence de la délégation, en lecture seule (décision n° 65) */
function CircuitLink({ delegation, circuits }: { delegation: Delegation; circuits?: Circuit[] }) {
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
      <p className="text-xs text-muted-foreground">{t('delegations.form.circuitHelp')}</p>
      {circuits && (
        <Link
          to={circuit ? `/circuits/${circuit.id}` : '/circuits'}
          className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline md:min-h-0"
        >
          {t('delegations.form.manageCircuits')}
          <ArrowUpRightIcon className="size-3.5 rtl:-scale-x-100" aria-hidden />
        </Link>
      )}
    </div>
  );
}

function DelegationForm({
  delegation,
  onClose,
  circuits,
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
    },
  });
  const { formRef, focusFirstError } = useFormErrorFocus();
  const { errors } = form.formState;

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    const body: UpdateBody = {
      version: delegation.version,
      ...(values.name !== delegation.name && { name: values.name }),
      ...(values.centerLat !== delegation.centerLat && { centerLat: values.centerLat }),
      ...(values.centerLng !== delegation.centerLng && { centerLng: values.centerLng }),
    };
    if (Object.keys(body).length === 1) {
      onClose();
      return;
    }
    try {
      await geoUpdateDelegation(delegation.id, body);
      await invalidatePaths(queryClient, API_PATHS.delegations, API_PATHS.circuits);
      toast.success(t('delegations.edit.saved', { name: values.name }));
      onClose();
    } catch (caught) {
      if (!applyServerFieldErrors(t, caught, form.setError, FIELDS)) setError(caught);
      focusFirstError();
    }
  }, focusFirstError);

  return (
    <form ref={formRef} onSubmit={(event) => void submit(event)} noValidate className="space-y-4">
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
          {(control) => <Input {...control} {...form.register('name')} maxLength={NAME_MAX} />}
        </Field>
      </Section>

      <Section title={t('delegations.form.sectionCircuit')}>
        <CircuitLink delegation={delegation} circuits={circuits} />
      </Section>

      <Section title={t('delegations.form.center')}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('coordinates.lat')} optional error={errors.centerLat?.message}>
            {(control) => (
              <Input
                {...control}
                {...form.register('centerLat')}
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
