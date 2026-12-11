import {
  geoUpdateDelegation,
  type Branch,
  type Circuit,
  type Delegation,
} from '@droppex/api-client';
import { GeoUpdateDelegationBody } from '@droppex/api-client/zod';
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
import { SaveIcon } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { API_PATHS, invalidatePaths } from '@/shared/api/invalidate';
import { Combobox, type ComboboxOption } from '@/shared/components/combobox';
import { Field } from '@/shared/components/field';
import { ProblemAlert } from '@/shared/components/states';
import { SubmitButton } from '@/shared/components/submit-button';
import { problemCode, problemMessage } from '@/shared/errors';
import { useFormErrorFocus } from '@/shared/forms/focus-first-error';
import { coordinateInput, coordinateText } from './geo-forms';

const ZoneSchema = z.object({
  branchId: z.string().nullable(),
  defaultCircuitId: z.string().nullable(),
  centerLat: coordinateInput(GeoUpdateDelegationBody.shape.centerLat),
  centerLng: coordinateInput(GeoUpdateDelegationBody.shape.centerLng),
});
type ZoneInput = z.input<typeof ZoneSchema>;
type ZoneOutput = z.output<typeof ZoneSchema>;

interface DelegationDialogProps {
  zone: Delegation | null;
  onClose: () => void;
  branches: Branch[];
  /** Absent : pas de droit `ops.circuits` en lecture, circuit non modifiable */
  circuits?: Circuit[];
}

/**
 * Rattachement d'une zone de livraison (`PATCH /geo/delegations/{id}`, `geo.referential`
 * Validation) : agence, circuit par défaut, centre. Agence et circuit sont enregistrés tels quels,
 * sans règle de cohérence (question n° 32 ouverte).
 */
export function DelegationDialog({ zone, onClose, branches, circuits }: DelegationDialogProps) {
  const { t } = useTranslation('geo');
  return (
    <Dialog open={zone !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        {zone && (
          <>
            <DialogHeader>
              <DialogTitle>{t('zones.edit.title', { name: zone.name })}</DialogTitle>
              <DialogDescription>{t('zones.edit.description')}</DialogDescription>
            </DialogHeader>
            <ZoneForm
              key={`${zone.id}-${zone.version}`}
              zone={zone}
              onClose={onClose}
              branches={branches}
              circuits={circuits}
            />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ZoneForm({
  zone,
  onClose,
  branches,
  circuits,
}: Omit<DelegationDialogProps, 'zone'> & { zone: Delegation }) {
  const { t } = useTranslation('geo');
  const queryClient = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const form = useForm<ZoneInput, unknown, ZoneOutput>({
    resolver: zodResolver(ZoneSchema),
    shouldFocusError: false,
    defaultValues: {
      branchId: zone.branchId,
      defaultCircuitId: zone.defaultCircuitId,
      centerLat: coordinateText(zone.centerLat),
      centerLng: coordinateText(zone.centerLng),
    },
  });
  const { formRef, focusFirstError } = useFormErrorFocus();
  const { errors } = form.formState;

  const branchName = new Map(branches.map((b) => [b.id, b.name]));
  const branchOptions: ComboboxOption[] = branches.map((b) => ({
    value: b.id,
    label: b.name,
    hint: b.code,
    keywords: [b.code],
  }));
  const circuitOptions: ComboboxOption[] = (circuits ?? []).map((c) => ({
    value: c.id,
    label: `${c.code} · ${c.name}`,
    group: branchName.get(c.branchId) ?? t('zones.form.otherBranch'),
    keywords: [c.code, c.name],
  }));
  // Circuit actuel hors de la liste (archivé ou hors périmètre) : affiché sans être proposé
  if (zone.defaultCircuitId && !circuitOptions.some((o) => o.value === zone.defaultCircuitId)) {
    circuitOptions.unshift({
      value: zone.defaultCircuitId,
      label: t('zones.form.unlistedCircuit'),
      disabled: true,
    });
  }

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    const body = {
      version: zone.version,
      ...(values.branchId !== zone.branchId && { branchId: values.branchId }),
      ...(circuits &&
        values.defaultCircuitId !== zone.defaultCircuitId && {
          defaultCircuitId: values.defaultCircuitId,
        }),
      ...(values.centerLat !== zone.centerLat && { centerLat: values.centerLat }),
      ...(values.centerLng !== zone.centerLng && { centerLng: values.centerLng }),
    };
    if (Object.keys(body).length === 1) {
      onClose();
      return;
    }
    try {
      await geoUpdateDelegation(zone.id, body);
      await invalidatePaths(queryClient, API_PATHS.delegations);
      toast.success(t('zones.edit.saved', { name: zone.name }));
      onClose();
    } catch (caught) {
      const code = problemCode(caught);
      if (code === 'BRANCH_NOT_FOUND' || code === 'BRANCH_ARCHIVED') {
        form.setError('branchId', { type: 'server', message: problemMessage(t, caught) });
      } else if (code === 'CIRCUIT_NOT_FOUND') {
        form.setError('defaultCircuitId', { type: 'server', message: problemMessage(t, caught) });
      } else setError(caught);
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
      <Field label={t('zones.columns.branch')} optional error={errors.branchId?.message}>
        {(control) => (
          <Controller
            control={form.control}
            name="branchId"
            render={({ field }) => (
              <Combobox
                control={control}
                value={field.value}
                onChange={field.onChange}
                allowClear
                options={branchOptions}
                placeholder={t('zones.form.noBranch')}
                searchPlaceholder={t('branches.searchPlaceholder')}
                emptyLabel={t('ui:noResults')}
              />
            )}
          />
        )}
      </Field>
      <Field
        label={t('zones.columns.circuit')}
        optional
        help={circuits ? t('zones.form.circuitHelp') : t('zones.form.circuitLocked')}
        error={errors.defaultCircuitId?.message}
      >
        {(control) => (
          <Controller
            control={form.control}
            name="defaultCircuitId"
            render={({ field }) => (
              <Combobox
                control={control}
                value={field.value}
                onChange={field.onChange}
                allowClear
                disabled={!circuits}
                options={circuitOptions}
                placeholder={t('zones.form.noCircuit')}
                searchPlaceholder={t('circuits.searchPlaceholder')}
                emptyLabel={t('circuits.noneForSearch')}
              />
            )}
          />
        )}
      </Field>
      <fieldset className="space-y-2">
        <legend className="text-xs font-semibold">{t('zones.form.center')}</legend>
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
      </fieldset>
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
