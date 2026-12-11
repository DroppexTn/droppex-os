import {
  circuitsCreate,
  circuitsSetOpenDays,
  circuitsUpdate,
  type Branch,
  type Circuit,
  type CircuitZone,
} from '@droppex/api-client';
import { CircuitsCreateBody } from '@droppex/api-client/zod';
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
import { RadioGroup, RadioGroupItem } from '@droppex/ui/components/radio-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@droppex/ui/components/select';
import { ToggleGroup, ToggleGroupItem } from '@droppex/ui/components/toggle-group';
import { cn } from '@droppex/ui/lib/utils';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { InfoIcon, SaveIcon } from 'lucide-react';
import { useId, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { API_PATHS, invalidatePaths } from '@/shared/api/invalidate';
import { Field, FieldSet } from '@/shared/components/field';
import { ProblemAlert } from '@/shared/components/states';
import { SubmitButton } from '@/shared/components/submit-button';
import { applyServerFieldErrors, problemCode, problemMessage } from '@/shared/errors';
import { useFormErrorFocus } from '@/shared/forms/focus-first-error';
import { trimmed } from '@/shared/forms/trimmed';
import { ISO_WEEKDAYS, upperCode, weekdayName } from './geo-forms';

const ZONES = ['A', 'B', 'C'] as const satisfies readonly CircuitZone[];
/**
 * Passages par semaine que DS-02 §2.1 donne aux zones A (6 j/7) et B (3 j/7) ; la zone C passe à
 * jours fixes. Indication seulement : les jours ne sont pas contrôlés (question n° 35).
 */
const EXPECTED_DAYS: Partial<Record<CircuitZone, number>> = { A: 6, B: 3 };

const CircuitSchema = z.object({
  branchId: z.string().min(1),
  code: CircuitsCreateBody.shape.code,
  name: trimmed(CircuitsCreateBody.shape.name),
  zone: CircuitsCreateBody.shape.zone,
  openDays: z.array(z.number().int().min(1).max(7)).max(7),
});
type CircuitValues = z.infer<typeof CircuitSchema>;
const FIELDS = ['branchId', 'code', 'name', 'zone', 'openDays'] as const;

function sameDays(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((day) => b.includes(day));
}

interface CircuitDialogProps {
  open: boolean;
  /** Absent : création */
  circuit?: Circuit;
  /** Agences du périmètre où créer un circuit */
  branches: Branch[];
  defaultBranchId?: string | null;
  onClose: () => void;
}

/**
 * Création ou modification d'un circuit (`ops.circuits` Édition, DS-08 §5.1) : code, nom, zone
 * A/B/C, qui porte le délai (DS-02 §2.1, décision n° 65), et jours de passage (jour ISO 1 = lundi).
 * Les délégations se gèrent depuis la fiche du circuit.
 */
export function CircuitDialog({
  open,
  circuit,
  branches,
  defaultBranchId,
  onClose,
}: CircuitDialogProps) {
  const { t } = useTranslation('geo');
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {circuit ? t('circuits.edit.title', { code: circuit.code }) : t('circuits.create')}
          </DialogTitle>
          <DialogDescription>
            {t(circuit ? 'circuits.edit.description' : 'circuits.createDescription')}
          </DialogDescription>
        </DialogHeader>
        {open && (
          <CircuitForm
            key={circuit ? `${circuit.id}-${circuit.version}` : 'new'}
            circuit={circuit}
            branches={branches}
            defaultBranchId={defaultBranchId}
            onClose={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function CircuitForm({
  circuit,
  branches,
  defaultBranchId,
  onClose,
}: Omit<CircuitDialogProps, 'open'>) {
  const { t, i18n } = useTranslation('geo');
  const queryClient = useQueryClient();
  const zoneId = useId();
  const [error, setError] = useState<unknown>(null);
  // Circuit tel qu'enregistré : après la modification, les jours suivent avec la nouvelle version
  const [saved, setSaved] = useState(circuit);
  const initialBranch =
    circuit?.branchId ??
    (branches.some((b) => b.id === defaultBranchId) ? defaultBranchId : branches[0]?.id) ??
    '';
  const form = useForm<CircuitValues>({
    resolver: zodResolver(CircuitSchema),
    shouldFocusError: false,
    defaultValues: {
      branchId: initialBranch,
      code: circuit?.code ?? '',
      name: circuit?.name ?? '',
      zone: circuit?.zone ?? 'A',
      openDays: circuit?.openDays ?? [],
    },
  });
  const { formRef, focusFirstError } = useFormErrorFocus();
  const { errors } = form.formState;
  const [zone, openDays] = useWatch({ control: form.control, name: ['zone', 'openDays'] });
  const expectedDays = EXPECTED_DAYS[zone];
  const branchName = branches.find((b) => b.id === circuit?.branchId)?.name;

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      if (!saved) {
        const created = await circuitsCreate({
          branchId: values.branchId,
          code: values.code,
          name: values.name.trim(),
          zone: values.zone,
          openDays: [...values.openDays].sort(),
        });
        await invalidatePaths(queryClient, API_PATHS.circuits);
        toast.success(t('circuits.created', { code: created.code }));
        onClose();
        return;
      }
      let current = saved;
      const patch = {
        ...(values.code !== current.code && { code: values.code }),
        ...(values.name.trim() !== current.name && { name: values.name.trim() }),
        ...(values.zone !== current.zone && { zone: values.zone }),
      };
      if (Object.keys(patch).length > 0) {
        current = await circuitsUpdate(current.id, { version: current.version, ...patch });
        setSaved(current);
      }
      if (!sameDays(values.openDays, current.openDays)) {
        current = await circuitsSetOpenDays(current.id, {
          version: current.version,
          weekdays: [...values.openDays].sort(),
        });
        setSaved(current);
      }
      await invalidatePaths(queryClient, API_PATHS.circuits, API_PATHS.delegations);
      if (current !== circuit) toast.success(t('circuits.saved', { code: current.code }));
      onClose();
    } catch (caught) {
      // Une partie peut déjà être enregistrée : les listes sont rechargées
      void invalidatePaths(queryClient, API_PATHS.circuits);
      if (problemCode(caught) === 'CIRCUIT_CODE_TAKEN') {
        form.setError('code', { type: 'server', message: problemMessage(t, caught) });
      } else if (
        problemCode(caught) === 'BRANCH_NOT_FOUND' ||
        problemCode(caught) === 'BRANCH_ARCHIVED'
      ) {
        form.setError('branchId', { type: 'server', message: problemMessage(t, caught) });
      } else if (
        !applyServerFieldErrors(t, caught, form.setError, FIELDS, { weekdays: 'openDays' })
      ) {
        setError(caught);
      }
      focusFirstError();
    }
  }, focusFirstError);

  return (
    <form ref={formRef} onSubmit={(event) => void submit(event)} noValidate className="space-y-4">
      {error !== null && <ProblemAlert error={error} onReload={onClose} />}
      {circuit ? (
        <p className="text-sm text-muted-foreground">
          {t('circuits.form.branchValue', { name: branchName ?? '—' })}
        </p>
      ) : (
        <Field label={t('circuits.columns.branch')} required error={errors.branchId?.message}>
          {(control) => (
            <Controller
              control={form.control}
              name="branchId"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger {...control} className="w-full">
                    <SelectValue placeholder={t('circuits.form.chooseBranch')} />
                  </SelectTrigger>
                  <SelectContent>
                    {branches.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          )}
        </Field>
      )}
      <div className="grid gap-4 sm:grid-cols-[9rem_1fr]">
        <Field
          label={t('circuits.columns.code')}
          required
          help={t('circuits.form.codeHelp')}
          error={errors.code?.message}
        >
          {(control) => (
            <Controller
              control={form.control}
              name="code"
              render={({ field }) => (
                <Input
                  {...control}
                  {...field}
                  onChange={(event) =>
                    field.onChange(upperCode(event.target.value).replace(/_/g, '-'))
                  }
                  className="font-mono uppercase"
                  dir="ltr"
                  maxLength={20}
                  placeholder="SOU-01"
                  autoFocus
                />
              )}
            />
          )}
        </Field>
        <Field label={t('circuits.columns.name')} required error={errors.name?.message}>
          {(control) => <Input {...control} {...form.register('name')} maxLength={120} />}
        </Field>
      </div>
      <FieldSet legend={t('circuits.columns.zone')} required error={errors.zone?.message}>
        <Controller
          control={form.control}
          name="zone"
          render={({ field }) => (
            <RadioGroup
              value={field.value}
              onValueChange={field.onChange}
              className="grid gap-2 sm:grid-cols-3"
            >
              {ZONES.map((option) => (
                <label
                  key={option}
                  htmlFor={`${zoneId}-${option}`}
                  className={cn(
                    'flex min-h-11 cursor-pointer items-start gap-2 rounded-xl border bg-card p-3 transition-colors duration-150 hover:bg-muted/50',
                    field.value === option &&
                      'border-primary bg-brand-50/60 ring-2 ring-primary/20 dark:bg-brand-500/10',
                  )}
                >
                  <RadioGroupItem
                    id={`${zoneId}-${option}`}
                    value={option}
                    aria-describedby={`${zoneId}-${option}-help`}
                    className="mt-0.5"
                  />
                  <span className="min-w-0 space-y-0.5">
                    <span className="block text-sm font-semibold">
                      {t('circuits.zone', { zone: option })}
                    </span>
                    <span
                      id={`${zoneId}-${option}-help`}
                      className="block text-xs leading-snug text-muted-foreground"
                    >
                      {t(`circuits.zoneHelp.${option}`)}
                    </span>
                  </span>
                </label>
              ))}
            </RadioGroup>
          )}
        />
      </FieldSet>
      <FieldSet
        legend={t('circuits.columns.openDays')}
        help={t('circuits.form.openDaysHelp')}
        error={errors.openDays?.message}
      >
        <Controller
          control={form.control}
          name="openDays"
          render={({ field }) => (
            <ToggleGroup
              type="multiple"
              variant="outline"
              value={field.value.map(String)}
              onValueChange={(value: string[]) => field.onChange(value.map(Number))}
              spacing={2}
              className="grid w-full grid-cols-7 gap-1.5"
            >
              {ISO_WEEKDAYS.map((day) => (
                <ToggleGroupItem
                  key={day}
                  value={String(day)}
                  aria-label={weekdayName(day, i18n.language, 'long')}
                  className="h-11 w-full rounded-lg px-0 text-xs capitalize sm:text-sm md:h-10"
                >
                  {weekdayName(day, i18n.language, 'short')}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          )}
        />
        {expectedDays !== undefined && openDays.length > 0 && openDays.length !== expectedDays && (
          <p
            className="mt-2 flex items-start gap-2 rounded-xl border border-info/30 bg-info/10 px-3 py-2 text-xs text-info"
            aria-live="polite"
          >
            <InfoIcon className="mt-px size-4 shrink-0" aria-hidden />
            {t('circuits.daysHint', { zone, expected: expectedDays })}
          </p>
        )}
      </FieldSet>
      <p className="text-xs text-muted-foreground">{t('circuits.zoneSource')}</p>
      <DialogFooter className="pt-2">
        <Button type="button" variant="ghost" onClick={onClose}>
          {t('ui:actions.cancel')}
        </Button>
        <SubmitButton
          pending={form.formState.isSubmitting}
          pendingLabel={circuit ? t('ui:actions.saving') : t('ui:actions.creating')}
          icon={<SaveIcon aria-hidden />}
          disabled={!circuit && branches.length === 0}
        >
          {circuit ? t('ui:actions.save') : t('circuits.createAction')}
        </SubmitButton>
      </DialogFooter>
    </form>
  );
}
