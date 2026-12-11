import {
  geoUpdateDelegation,
  type Branch,
  type Circuit,
  type Delegation,
  type DeliveryDelay,
} from '@droppex/api-client';
import {
  GeoUpdateDelegationBody,
  geoUpdateDelegationBodyDeliveryOneMinHoursMax as MAX_HOURS,
  geoUpdateDelegationBodyDeliveryOneMinHoursMin as MIN_HOURS,
  geoUpdateDelegationBodyDeliveryTwoPerWeekMax as MAX_PER_WEEK,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@droppex/ui/components/select';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import {
  BanIcon,
  CalendarDaysIcon,
  CircleHelpIcon,
  ClockIcon,
  EyeIcon,
  SaveIcon,
} from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { API_PATHS, invalidatePaths } from '@/shared/api/invalidate';
import { Combobox, type ComboboxOption } from '@/shared/components/combobox';
import { Field } from '@/shared/components/field';
import { RadioCards, type RadioCardOption } from '@/shared/components/radio-cards';
import { ProblemAlert } from '@/shared/components/states';
import { SubmitButton } from '@/shared/components/submit-button';
import { applyServerFieldErrors, problemCode, problemMessage } from '@/shared/errors';
import { useFormErrorFocus } from '@/shared/forms/focus-first-error';
import { trimmed } from '@/shared/forms/trimmed';
import { i18n } from '@/shared/i18n';
import { formatDeliveryDelay } from './delivery-delay';
import { coordinateInput, coordinateText, weeklyRounds } from './geo-forms';

type DeliveryDelayKind = DeliveryDelay['kind'];
type UpdateBody = Parameters<typeof geoUpdateDelegation>[1];

const DELAY_KINDS = [
  'HOURS',
  'WEEKLY',
  'OUT_OF_ZONE',
  'UNDEFINED',
] as const satisfies readonly DeliveryDelayKind[];
const DELAY_ICONS = {
  HOURS: ClockIcon,
  WEEKLY: CalendarDaysIcon,
  OUT_OF_ZONE: BanIcon,
  UNDEFINED: CircleHelpIcon,
} as const;
/** Période des passages réguliers, en semaines */
const PERIODS = ['1', '2'] as const;

/** Nombre entier saisi en texte : vide = aucune valeur */
const integerText = z
  .string()
  .trim()
  .transform((value, ctx) => {
    if (value === '') return null;
    const number = Number(value);
    if (!Number.isInteger(number)) {
      ctx.addIssue({ code: 'custom', message: i18n.t('ui:form.invalid') });
      return z.NEVER;
    }
    return number;
  });

const ZoneSchema = z
  .object({
    name: trimmed(z.string().min(NAME_MIN).max(NAME_MAX)),
    delayKind: z.enum(DELAY_KINDS),
    minHours: integerText,
    maxHours: integerText,
    passes: integerText,
    period: z.enum(PERIODS),
    branchId: z.string().nullable(),
    defaultCircuitId: z.string().nullable(),
    centerLat: coordinateInput(GeoUpdateDelegationBody.shape.centerLat),
    centerLng: coordinateInput(GeoUpdateDelegationBody.shape.centerLng),
  })
  .superRefine((zone, ctx) => {
    const required = (path: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message: i18n.t('ui:form.required') });
    const range = (path: string, value: number, min: number, max: number) => {
      if (value < min)
        ctx.addIssue({
          code: 'custom',
          path: [path],
          message: i18n.t('ui:form.min', { value: min }),
        });
      else if (value > max)
        ctx.addIssue({
          code: 'custom',
          path: [path],
          message: i18n.t('ui:form.max', { value: max }),
        });
    };
    if (zone.delayKind === 'HOURS') {
      if (zone.minHours === null) required('minHours');
      else range('minHours', zone.minHours, MIN_HOURS, MAX_HOURS);
      if (zone.maxHours !== null) {
        range('maxHours', zone.maxHours, MIN_HOURS, MAX_HOURS);
        if (zone.minHours !== null && zone.maxHours < zone.minHours) {
          ctx.addIssue({
            code: 'custom',
            path: ['maxHours'],
            message: i18n.t('geo:zones.form.maxBelowMin'),
          });
        }
      }
    }
    if (zone.delayKind === 'WEEKLY') {
      if (zone.passes === null) required('passes');
      else range('passes', zone.passes, 1, MAX_PER_WEEK * Number(zone.period));
    }
  });
type ZoneInput = z.input<typeof ZoneSchema>;
type ZoneOutput = z.output<typeof ZoneSchema>;
const FIELDS = ['name', 'minHours', 'maxHours', 'passes', 'branchId', 'defaultCircuitId'] as const;
/** Chemins du serveur (`errors[]`) vers les champs du formulaire */
const PATHS = {
  'delivery.minHours': 'minHours',
  'delivery.maxHours': 'maxHours',
  'delivery.perWeek': 'passes',
};

/** Délai du formulaire → corps de la requête */
function deliveryOf(values: ZoneOutput): NonNullable<UpdateBody['delivery']> {
  switch (values.delayKind) {
    case 'HOURS':
      return { kind: 'HOURS', minHours: values.minHours!, maxHours: values.maxHours ?? null };
    case 'WEEKLY':
      return { kind: 'WEEKLY', perWeek: values.passes! / Number(values.period) };
    default:
      return { kind: values.delayKind };
  }
}

function sameDelivery(zone: Delegation, next: NonNullable<UpdateBody['delivery']>): boolean {
  const current = zone.delivery;
  if (current.kind !== next.kind) return false;
  if (next.kind === 'HOURS') {
    return (
      current.minHours === next.minHours && current.maxHours === (next.maxHours ?? next.minHours)
    );
  }
  if (next.kind === 'WEEKLY') return Math.abs((current.perWeek ?? 0) - next.perWeek) < 0.005;
  return true;
}

interface DelegationDialogProps {
  zone: Delegation | null;
  onClose: () => void;
  branches: Branch[];
  /** Absent : pas de droit `ops.circuits` en lecture, circuit non modifiable */
  circuits?: Circuit[];
}

/**
 * Modification d'une zone de livraison (`PATCH /geo/delegations/{id}`, `geo.referential`
 * Validation) : nom et délai (décision n° 64), agence, circuit par défaut, centre GPS. Agence et
 * circuit sont enregistrés tels quels, sans règle de cohérence (question n° 32 ouverte).
 */
export function DelegationDialog({ zone, onClose, branches, circuits }: DelegationDialogProps) {
  const { t } = useTranslation('geo');
  return (
    <Dialog open={zone !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-xl">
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

/** Champ suivi de son unité (« h »), à la fin du champ quel que soit le sens de lecture */
function UnitInput({ unit, children }: { unit: string; children: ReactNode }) {
  return (
    <div className="relative">
      {children}
      <span
        className="pointer-events-none absolute inset-y-0 end-3 flex items-center text-sm text-muted-foreground"
        aria-hidden
      >
        {unit}
      </span>
    </div>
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

function ZoneForm({
  zone,
  onClose,
  branches,
  circuits,
}: Omit<DelegationDialogProps, 'zone'> & { zone: Delegation }) {
  const {
    t,
    i18n: { language },
  } = useTranslation('geo');
  const queryClient = useQueryClient();
  const delayId = useId();
  const [error, setError] = useState<unknown>(null);
  const rounds = zone.delivery.perWeek !== null ? weeklyRounds(zone.delivery.perWeek) : null;
  const form = useForm<ZoneInput, unknown, ZoneOutput>({
    resolver: zodResolver(ZoneSchema),
    shouldFocusError: false,
    defaultValues: {
      name: zone.name,
      delayKind: zone.delivery.kind,
      minHours: zone.delivery.minHours?.toString() ?? '',
      maxHours:
        zone.delivery.maxHours !== null && zone.delivery.maxHours !== zone.delivery.minHours
          ? String(zone.delivery.maxHours)
          : '',
      passes: rounds ? String(rounds.passes) : '',
      period: rounds?.weeks === 2 ? '2' : '1',
      branchId: zone.branchId,
      defaultCircuitId: zone.defaultCircuitId,
      centerLat: coordinateText(zone.centerLat),
      centerLng: coordinateText(zone.centerLng),
    },
  });
  const { formRef, focusFirstError } = useFormErrorFocus();
  const { errors } = form.formState;
  const [delayKind, minHours, maxHours, passes, period] = useWatch({
    control: form.control,
    name: ['delayKind', 'minHours', 'maxHours', 'passes', 'period'],
  });

  // Aperçu du délai tel qu'il sera affiché partout
  const previewMin = Number(minHours);
  const previewMax = maxHours.trim() === '' ? previewMin : Number(maxHours);
  const preview =
    delayKind === 'HOURS'
      ? Number.isInteger(previewMin) && previewMin > 0 && previewMax >= previewMin
        ? formatDeliveryDelay(
            t,
            { kind: 'HOURS', minHours: previewMin, maxHours: previewMax, perWeek: null },
            language,
          )
        : null
      : delayKind === 'WEEKLY'
        ? Number.isInteger(Number(passes)) && Number(passes) > 0
          ? formatDeliveryDelay(
              t,
              {
                kind: 'WEEKLY',
                minHours: null,
                maxHours: null,
                perWeek: Number(passes) / Number(period),
              },
              language,
            )
          : null
        : formatDeliveryDelay(t, {
            kind: delayKind,
            minHours: null,
            maxHours: null,
            perWeek: null,
          });

  const delayOptions: RadioCardOption<DeliveryDelayKind>[] = DELAY_KINDS.map((kind) => ({
    value: kind,
    icon: DELAY_ICONS[kind],
    label: t(`delivery.${kind}`),
    help: t(`delivery.help.${kind}`),
  }));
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
    const delivery = deliveryOf(values);
    const body: UpdateBody = {
      version: zone.version,
      ...(values.name !== zone.name && { name: values.name }),
      ...(!sameDelivery(zone, delivery) && { delivery }),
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
      toast.success(t('zones.edit.saved', { name: values.name }));
      onClose();
    } catch (caught) {
      const code = problemCode(caught);
      if (code === 'BRANCH_NOT_FOUND' || code === 'BRANCH_ARCHIVED') {
        form.setError('branchId', { type: 'server', message: problemMessage(t, caught) });
      } else if (code === 'CIRCUIT_NOT_FOUND') {
        form.setError('defaultCircuitId', { type: 'server', message: problemMessage(t, caught) });
      } else if (!applyServerFieldErrors(t, caught, form.setError, FIELDS, PATHS)) {
        setError(caught);
      }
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
      <Section title={t('zones.form.sectionZone')}>
        <Field label={t('zones.form.name')} required error={errors.name?.message}>
          {(control) => <Input {...control} {...form.register('name')} maxLength={NAME_MAX} />}
        </Field>
      </Section>

      <Section title={t('zones.form.sectionDelivery')}>
        <div role="group" aria-label={t('zones.form.delayKind')}>
          <Controller
            control={form.control}
            name="delayKind"
            render={({ field }) => (
              <RadioCards
                id={delayId}
                value={field.value}
                onChange={(kind) => {
                  field.onChange(kind);
                  form.clearErrors(['minHours', 'maxHours', 'passes']);
                }}
                options={delayOptions}
              />
            )}
          />
        </div>
        {delayKind === 'HOURS' && (
          <div className="space-y-1.5">
            <div className="grid grid-cols-2 gap-3">
              <Field label={t('zones.form.minHours')} required error={errors.minHours?.message}>
                {(control) => (
                  <UnitInput unit={t('zones.form.hoursUnit')}>
                    <Input
                      {...control}
                      {...form.register('minHours')}
                      inputMode="numeric"
                      dir="ltr"
                      placeholder="24"
                      className="pe-9"
                    />
                  </UnitInput>
                )}
              </Field>
              <Field label={t('zones.form.maxHours')} optional error={errors.maxHours?.message}>
                {(control) => (
                  <UnitInput unit={t('zones.form.hoursUnit')}>
                    <Input
                      {...control}
                      {...form.register('maxHours')}
                      inputMode="numeric"
                      dir="ltr"
                      className="pe-9"
                    />
                  </UnitInput>
                )}
              </Field>
            </div>
            <p className="text-xs text-muted-foreground">{t('zones.form.maxHoursHelp')}</p>
          </div>
        )}
        {delayKind === 'WEEKLY' && (
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('zones.form.passes')} required error={errors.passes?.message}>
              {(control) => (
                <Input
                  {...control}
                  {...form.register('passes')}
                  inputMode="numeric"
                  dir="ltr"
                  placeholder="2"
                />
              )}
            </Field>
            <Field label={t('zones.form.period')}>
              {(control) => (
                <Controller
                  control={form.control}
                  name="period"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id={control.id} className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1">{t('zones.form.week')}</SelectItem>
                        <SelectItem value="2">{t('zones.form.twoWeeks')}</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              )}
            </Field>
          </div>
        )}
        <p
          className="flex items-center gap-2 rounded-xl border border-dashed bg-muted/40 px-3 py-2 text-sm"
          aria-live="polite"
        >
          <EyeIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="text-muted-foreground">{t('zones.form.previewLabel')}</span>
          <span className="font-semibold">{preview ?? '—'}</span>
        </p>
      </Section>

      <Section title={t('zones.form.sectionLinks')}>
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
      </Section>

      <Section title={t('zones.form.center')}>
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
