import { IdempotencyAttempt, idempotent } from '@droppex/api-client/http';
import {
  parcelsCreate,
  parcelsRecipient,
  parcelsSmartPaste,
  parcelsUpdate,
  type Parcel,
  type ParcelCreateBody,
  type ParcelFormData,
  type ParcelService,
  type SmartPasteResult,
} from '@droppex/api-client';
import { formatAmount, type Language } from '@droppex/i18n';
import { Button } from '@droppex/ui/components/button';
import { Checkbox } from '@droppex/ui/components/checkbox';
import { Input } from '@droppex/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@droppex/ui/components/select';
import { Textarea } from '@droppex/ui/components/textarea';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ClipboardPasteIcon,
  CopyPlusIcon,
  PackageCheckIcon,
  PrinterIcon,
  PackageIcon,
  RepeatIcon,
  SaveIcon,
  ShieldCheckIcon,
  SparklesIcon,
  Undo2Icon,
  UserRoundSearchIcon,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { ConfirmDialog } from '@/shared/components/confirm-dialog';
import { DelegationPicker } from '@/shared/components/delegation-picker';
import { Field, FieldSet } from '@/shared/components/field';
import { FormSection } from '@/shared/components/form-section';
import { MoneyInput } from '@/shared/components/money-input';
import { PhoneInput } from '@/shared/components/phone-input';
import { RadioCards } from '@/shared/components/radio-cards';
import { ProblemAlert } from '@/shared/components/states';
import { SubmitButton } from '@/shared/components/submit-button';
import { applyServerFieldErrors, problemMessage } from '@/shared/errors';
import { useFormErrorFocus } from '@/shared/forms/focus-first-error';
import { trimmed } from '@/shared/forms/trimmed';
import { millimesToInput, parseAmountToMillimes } from '@/shared/money';
import { goodsTypeName } from '@/shared/parcels';
import { FEATURES } from '@/shared/permissions/permissions';
import { useCan } from '@/shared/permissions/use-can';

/** DS-03 §4.2 : mobile tunisien de 8 chiffres commençant par 2, 4, 5, 7 ou 9 */
const TN_PHONE = /^[24579]\d{7}$/;

const FORM_FIELDS = [
  'recipientName',
  'phone1',
  'phone2',
  'governorateId',
  'delegationId',
  'addressNote',
  'cod',
  'size',
  'service',
  'exchangeDescription',
  'cartonsCount',
  'goodsTypeId',
  'remark',
  'insurance',
  'subAccountId',
  'orderId',
  'openingAllowed',
  'fragile',
  'timeSlot',
] as const;

/** Chemins du serveur → champs du formulaire */
const PATH_MAP = { codMillimes: 'cod' };

export interface ParcelFormValues {
  recipientName: string;
  phone1: string;
  phone2: string;
  governorateId: string;
  delegationId: string;
  addressNote: string;
  cod: string;
  size: 'P' | 'M' | 'G';
  service: ParcelService;
  exchangeDescription: string;
  cartonsCount: string;
  goodsTypeId: string;
  remark: string;
  insurance: boolean;
  subAccountId: string;
  orderId: string;
  openingAllowed: boolean;
  fragile: boolean;
  timeSlot: '' | 'MORNING' | 'AFTERNOON';
}

/** Valeurs d'un formulaire vide ; `keep` garde service, taille, type et boutique (« créer un autre ») */
function emptyValues(keep?: Partial<ParcelFormValues>): ParcelFormValues {
  return {
    recipientName: '',
    phone1: '',
    phone2: '',
    governorateId: '',
    delegationId: '',
    addressNote: '',
    cod: '',
    size: 'P',
    service: 'DELIVERY',
    exchangeDescription: '',
    cartonsCount: '1',
    goodsTypeId: '',
    remark: '',
    insurance: false,
    subAccountId: '',
    orderId: '',
    openingAllowed: false,
    fragile: false,
    timeSlot: '',
    ...keep,
  };
}

/** Valeurs du formulaire depuis un brouillon existant (modification, DS-03 §5.1) */
function valuesOf(parcel: Parcel): ParcelFormValues {
  return {
    recipientName: parcel.recipientName,
    phone1: parcel.phone1,
    phone2: parcel.phone2 ?? '',
    governorateId: parcel.governorateId,
    delegationId: parcel.delegationId,
    addressNote: parcel.addressNote,
    cod: millimesToInput(parcel.codMillimes),
    size: parcel.size === 'TG' ? 'G' : parcel.size,
    service: parcel.service,
    exchangeDescription: parcel.exchange?.description ?? '',
    cartonsCount: String(parcel.cartonsCount),
    goodsTypeId: parcel.goodsTypeId,
    remark: parcel.remark ?? '',
    insurance: parcel.insurance,
    subAccountId: parcel.subAccountId ?? '',
    orderId: parcel.orderId ?? '',
    openingAllowed: parcel.openingAllowed ?? false,
    fragile: parcel.fragile,
    timeSlot: parcel.timeSlot ?? '',
  };
}

/** Corps envoyé au serveur (création ; la modification y ajoute `version`) */
function toBody(values: ParcelFormValues, pro: boolean): ParcelCreateBody {
  return {
    recipientName: values.recipientName.trim(),
    phone1: values.phone1,
    phone2: values.phone2 ? values.phone2 : null,
    governorateId: values.governorateId,
    delegationId: values.delegationId,
    addressNote: values.addressNote.trim(),
    codMillimes: parseAmountToMillimes(values.cod) ?? 0,
    size: values.size,
    service: values.service,
    exchangeDescription:
      values.service === 'DELIVERY_EXCHANGE' ? values.exchangeDescription.trim() : null,
    cartonsCount: Number(values.cartonsCount),
    goodsTypeId: values.goodsTypeId,
    remark: values.remark.trim() ? values.remark.trim() : null,
    insurance: values.insurance,
    // Champs Pro (décision n° 114) : jamais envoyés par un compte Lite
    ...(pro
      ? {
          subAccountId: values.subAccountId ? values.subAccountId : null,
          orderId: values.orderId.trim() ? values.orderId.trim() : null,
          openingAllowed: values.openingAllowed ? true : null,
          fragile: values.fragile,
          timeSlot: values.timeSlot ? values.timeSlot : null,
        }
      : { fragile: false }),
  };
}

/**
 * Formulaire « Créer colis » (DS-03 §4.2, DS-04 §4.1) : Destinataire à gauche, Expédition à droite
 * dès 1024 px ; frais calculés en direct depuis les coûts du compte (décisions n° 99 et 112) ;
 * assurance confirmée par une fenêtre (DS-03 §4.2) ; section Pro pour un compte Pro Sender
 * seulement. Les erreurs du serveur se placent sous leur champ.
 */
/** Suite de l'enregistrement, selon le bouton cliqué */
export type SaveNext = 'open' | 'new' | 'print';

export function ParcelForm({
  formData,
  initial,
  presetService,
  onSaved,
}: {
  formData: ParcelFormData;
  /** Brouillon à modifier ; absent : création */
  initial?: Parcel;
  /** Service présélectionné (`?service=DELIVERY_EXCHANGE` du bouton d'en-tête, DS-03 §3.1) */
  presetService?: ParcelService;
  /**
   * Après l'enregistrement : `open` (fiche), `new` (« Enregistrer et créer un autre »),
   * `print` (« Enregistrer et imprimer », DS-03 §4.2 point 4)
   */
  onSaved: (parcel: Parcel, next: SaveNext) => void;
}) {
  const { t, i18n } = useTranslation('portal');
  const lang = i18n.language as Language;
  const pro = formData.offer === 'PRO';
  const [error, setError] = useState<unknown>(null);
  const [insuranceAsk, setInsuranceAsk] = useState(false);
  const attempt = useState(() => new IdempotencyAttempt())[0];
  // Bouton d'envoi cliqué ; « Enregistrer et imprimer » demande `labels` Édition (décision n° 120)
  const nextStep = useRef<SaveNext>('open');
  const canPrint = useCan(FEATURES.labels, 'WRITE');

  const schema = useMemo(
    () =>
      z
        .object({
          recipientName: trimmed(z.string().min(2).max(120)),
          phone1: z.string().regex(TN_PHONE, t('parcels.form.phoneInvalid')),
          phone2: z.union([
            z.literal(''),
            z.string().regex(TN_PHONE, t('parcels.form.phoneInvalid')),
          ]),
          governorateId: z.string().min(1, t('parcels.form.governorateRequired')),
          delegationId: z.string().min(1, t('parcels.form.delegationRequired')),
          addressNote: trimmed(z.string().min(3).max(500)),
          cod: z.string().refine((value) => parseAmountToMillimes(value) !== null, {
            message: t('parcels.form.codInvalid'),
          }),
          size: z.enum(['P', 'M', 'G']),
          service: z.enum(['DELIVERY', 'DELIVERY_EXCHANGE', 'PICKUP_RETURN']),
          exchangeDescription: z.string().trim().max(300),
          cartonsCount: z.string(),
          goodsTypeId: z.string().min(1, t('parcels.form.goodsTypeRequired')),
          remark: z.string().trim().max(500),
          insurance: z.boolean(),
          subAccountId: z.string(),
          orderId: z.string().trim().max(80),
          openingAllowed: z.boolean(),
          fragile: z.boolean(),
          timeSlot: z.enum(['', 'MORNING', 'AFTERNOON']),
        })
        .superRefine((values, ctx) => {
          // DS-04 §4.1.5 : la nature de l'article à récupérer est obligatoire en Livraison + échange
          if (values.service === 'DELIVERY_EXCHANGE' && !values.exchangeDescription.trim()) {
            ctx.addIssue({
              code: 'custom',
              path: ['exchangeDescription'],
              message: t('parcels.form.exchangeDescriptionRequired'),
            });
          }
        }),
    [t],
  );

  const form = useForm<ParcelFormValues>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    shouldFocusError: false,
    defaultValues: initial
      ? valuesOf(initial)
      : emptyValues(presetService ? { service: presetService } : undefined),
  });
  const { errors, isSubmitting } = form.formState;
  const { formRef, focusFirstError } = useFormErrorFocus();

  const [size, service] = useWatch({
    control: form.control,
    name: ['size', 'service'],
  });

  // Frais TTC en direct (décisions n° 99 et 112) : base + supplément Moyen ou Grand
  const supplement =
    size === 'M'
      ? formData.mediumSupplementMillimes
      : size === 'G'
        ? formData.largeSupplementMillimes
        : 0;
  const deliveryFee = formData.deliveryCostMillimes + supplement;

  // Auto-complétion par téléphone (DS-03 §4.2) : colis du compte seulement, jamais rien d'écrasé
  const [suggestion, setSuggestion] = useState<Awaited<ReturnType<typeof parcelsRecipient>> | null>(
    null,
  );
  const lastLookup = useRef('');
  const lookupRecipient = async (phone: string) => {
    if (initial || !TN_PHONE.test(phone) || phone === lastLookup.current) return;
    lastLookup.current = phone;
    try {
      const found = await parcelsRecipient(phone);
      if (!found) return;
      const current = form.getValues();
      const empty =
        !current.recipientName &&
        !current.governorateId &&
        !current.delegationId &&
        !current.addressNote;
      if (empty) {
        fillRecipient(found);
        toast.info(t('parcels.form.recipientFilled', { name: found.recipientName }));
      } else {
        setSuggestion(found);
      }
    } catch {
      // L'auto-complétion est une aide : une erreur réseau ne bloque jamais la saisie
    }
  };
  const fillRecipient = (found: NonNullable<Awaited<ReturnType<typeof parcelsRecipient>>>) => {
    form.setValue('recipientName', found.recipientName, { shouldValidate: true });
    if (found.phone2) form.setValue('phone2', found.phone2);
    form.setValue('governorateId', found.governorateId, { shouldValidate: true });
    form.setValue('delegationId', found.delegationId, { shouldValidate: true });
    form.setValue('addressNote', found.addressNote, { shouldValidate: true });
    setSuggestion(null);
  };

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    const next = nextStep.current;
    const again = next === 'new';
    try {
      let saved: Parcel;
      if (initial) {
        saved = await parcelsUpdate(initial.ref, {
          ...toBody(values, pro),
          version: initial.version,
        });
      } else {
        // Une Idempotency-Key par tentative (DAT §8, §12) : un double clic ne crée qu'un colis
        saved = await parcelsCreate(toBody(values, pro), idempotent(attempt.key()));
        attempt.settle();
      }
      toast.success(
        initial
          ? t('parcels.form.updated', { ref: saved.ref })
          : t('parcels.form.created', { ref: saved.ref }),
      );
      if (again) {
        // « Enregistrer et créer un autre » : service, taille, type et boutique gardés (cadrage)
        form.reset(
          emptyValues({
            service: values.service,
            size: values.size,
            goodsTypeId: values.goodsTypeId,
            subAccountId: values.subAccountId,
          }),
        );
        lastLookup.current = '';
        setSuggestion(null);
      }
      onSaved(saved, next);
    } catch (caught) {
      if (!initial) attempt.settle(caught);
      if (applyServerFieldErrors(t, caught, form.setError, FORM_FIELDS, PATH_MAP)) {
        focusFirstError();
        return;
      }
      setError(caught);
    } finally {
      nextStep.current = 'open';
    }
  }, focusFirstError);

  const serviceOptions = [
    {
      value: 'DELIVERY' as const,
      icon: PackageIcon,
      label: t('parcels.services.DELIVERY'),
      help: t('parcels.form.serviceDeliveryHelp'),
    },
    {
      value: 'DELIVERY_EXCHANGE' as const,
      icon: RepeatIcon,
      label: t('parcels.services.DELIVERY_EXCHANGE'),
      help: t('parcels.form.serviceExchangeHelp'),
    },
    {
      value: 'PICKUP_RETURN' as const,
      icon: Undo2Icon,
      label: t('parcels.services.PICKUP_RETURN'),
      help: t('parcels.form.serviceReturnSoon'),
      disabled: true,
    },
  ];

  // Smart Paste (DS-03 §4.1) : des propositions, vérifiées par le marchand ; jamais rien d'écrasé
  const applySmartPaste = (result: SmartPasteResult) => {
    const current = form.getValues();
    let applied = 0;
    const fill = (field: keyof ParcelFormValues, value: string | null) => {
      if (!value || current[field]) return;
      form.setValue(field, value, { shouldValidate: true });
      applied += 1;
    };
    fill('phone1', result.phone1);
    fill('phone2', result.phone2);
    fill('recipientName', result.recipientName);
    if (!current.governorateId && !current.delegationId && result.governorateId) {
      form.setValue('governorateId', result.governorateId, { shouldValidate: true });
      if (result.delegationId)
        form.setValue('delegationId', result.delegationId, { shouldValidate: true });
      applied += 1;
    }
    fill('addressNote', result.addressNote);
    if (applied === 0) toast.info(t('parcels.form.smartPasteNothing'));
    else toast.success(t('parcels.form.smartPasteApplied', { count: applied }));
  };

  return (
    <form ref={formRef} onSubmit={(event) => void submit(event)} noValidate className="space-y-6">
      {error !== null && <ProblemAlert error={error} />}

      {!initial && <SmartPastePanel onResult={applySmartPaste} />}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <FormSection
          title={t('parcels.form.recipient')}
          description={t('parcels.form.recipientHelp')}
        >
          <Field label={t('parcels.form.phone1')} required error={errors.phone1?.message}>
            {(control) => (
              <PhoneInput
                {...control}
                {...form.register('phone1', {
                  onChange: (event) => void lookupRecipient(event.target.value),
                })}
              />
            )}
          </Field>
          {suggestion && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fillRecipient(suggestion)}
            >
              <UserRoundSearchIcon aria-hidden />
              {t('parcels.form.recipientSuggestion', { name: suggestion.recipientName })}
            </Button>
          )}
          <Field label={t('parcels.form.phone2')} optional error={errors.phone2?.message}>
            {(control) => <PhoneInput {...control} {...form.register('phone2')} />}
          </Field>
          <Field
            label={t('parcels.form.recipientName')}
            required
            error={errors.recipientName?.message}
          >
            {(control) => (
              <Input
                {...control}
                {...form.register('recipientName')}
                autoComplete="off"
                maxLength={120}
              />
            )}
          </Field>
          <Controller
            control={form.control}
            name="delegationId"
            render={() => (
              <DelegationPicker
                governorateId={form.watch('governorateId')}
                delegationId={form.watch('delegationId')}
                onChange={({ governorateId, delegationId }) => {
                  form.setValue('governorateId', governorateId, { shouldValidate: true });
                  form.setValue('delegationId', delegationId, { shouldValidate: true });
                }}
                governorateError={errors.governorateId?.message}
                delegationError={errors.delegationId?.message}
                required
              />
            )}
          />
          <Field label={t('parcels.form.addressNote')} required error={errors.addressNote?.message}>
            {(control) => (
              <Textarea {...control} {...form.register('addressNote')} rows={3} maxLength={500} />
            )}
          </Field>
        </FormSection>

        <FormSection
          title={t('parcels.form.shipment')}
          description={t('parcels.form.shipmentHelp')}
        >
          <Field
            label={t('parcels.form.cod')}
            required
            error={errors.cod?.message}
            help={t('parcels.form.codHelp')}
          >
            {(control) => <MoneyInput {...control} {...form.register('cod')} />}
          </Field>

          <Controller
            control={form.control}
            name="size"
            render={({ field }) => (
              <FieldSet legend={t('parcels.form.size')} required error={errors.size?.message}>
                <RadioCards
                  id="parcel-size"
                  value={field.value}
                  onChange={field.onChange}
                  className="sm:grid-cols-3"
                  options={[
                    {
                      value: 'P',
                      icon: PackageIcon,
                      label: t('parcels.sizes.P'),
                      help: formatAmount(formData.deliveryCostMillimes, lang),
                    },
                    {
                      value: 'M',
                      icon: PackageIcon,
                      label: t('parcels.sizes.M'),
                      help: formatAmount(
                        formData.deliveryCostMillimes + formData.mediumSupplementMillimes,
                        lang,
                      ),
                    },
                    {
                      value: 'G',
                      icon: PackageIcon,
                      label: t('parcels.sizes.G'),
                      help: formatAmount(
                        formData.deliveryCostMillimes + formData.largeSupplementMillimes,
                        lang,
                      ),
                    },
                  ]}
                />
              </FieldSet>
            )}
          />

          <Field label={t('parcels.form.deliveryFee')} help={t('parcels.form.deliveryFeeHelp')}>
            {(control) => (
              <Input
                {...control}
                value={formatAmount(deliveryFee, lang)}
                readOnly
                disabled
                className="tabular-nums"
              />
            )}
          </Field>

          <Controller
            control={form.control}
            name="service"
            render={({ field }) => (
              <FieldSet legend={t('parcels.form.service')} required error={errors.service?.message}>
                <RadioCards
                  id="parcel-service"
                  value={field.value}
                  onChange={field.onChange}
                  className="sm:grid-cols-1"
                  options={serviceOptions}
                />
              </FieldSet>
            )}
          />

          {service === 'DELIVERY_EXCHANGE' && (
            <Field
              label={t('parcels.form.exchangeDescription')}
              required
              error={errors.exchangeDescription?.message}
              help={t('parcels.form.exchangeDescriptionHelp')}
            >
              {(control) => (
                <Input
                  {...control}
                  {...form.register('exchangeDescription')}
                  autoComplete="off"
                  maxLength={300}
                />
              )}
            </Field>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Controller
              control={form.control}
              name="cartonsCount"
              render={({ field }) => (
                <Field label={t('parcels.form.cartonsCount')} help={t('parcels.form.cartonsHelp')}>
                  {(control) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id={control.id} aria-label={t('parcels.form.cartonsCount')}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Array.from({ length: 10 }, (_, i) => (
                          <SelectItem key={i + 1} value={String(i + 1)}>
                            {i + 1}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="goodsTypeId"
              render={({ field }) => (
                <Field
                  label={t('parcels.form.goodsType')}
                  required
                  error={errors.goodsTypeId?.message}
                >
                  {(control) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id={control.id} aria-invalid={control['aria-invalid']}>
                        <SelectValue placeholder={t('parcels.form.goodsTypePlaceholder')} />
                      </SelectTrigger>
                      <SelectContent>
                        {formData.goodsTypes.map((type) => (
                          <SelectItem key={type.id} value={type.id}>
                            {goodsTypeName(type, i18n.language)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </Field>
              )}
            />
          </div>

          <Field label={t('parcels.form.remark')} optional error={errors.remark?.message}>
            {(control) => (
              <Textarea {...control} {...form.register('remark')} rows={2} maxLength={500} />
            )}
          </Field>

          <Controller
            control={form.control}
            name="insurance"
            render={({ field }) => (
              <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border bg-card p-3">
                <Checkbox
                  checked={field.value}
                  onCheckedChange={(checked) => {
                    if (checked === true) setInsuranceAsk(true);
                    else field.onChange(false);
                  }}
                  className="mt-0.5"
                  aria-describedby="parcel-insurance-help"
                />
                <span className="space-y-0.5">
                  <span className="flex items-center gap-1.5 text-sm font-medium">
                    <ShieldCheckIcon className="size-4 text-muted-foreground" aria-hidden />
                    {t('parcels.form.insurance')}
                  </span>
                  <span id="parcel-insurance-help" className="block text-xs text-muted-foreground">
                    {t('parcels.form.insuranceHelp', {
                      amount: formatAmount(formData.insuranceFeeMillimes, lang),
                    })}
                  </span>
                </span>
              </label>
            )}
          />
        </FormSection>
      </div>

      {pro && (
        <FormSection title={t('parcels.form.pro')} description={t('parcels.form.proHelp')}>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Controller
              control={form.control}
              name="subAccountId"
              render={({ field }) => (
                <Field label={t('parcels.form.shop')} error={errors.subAccountId?.message}>
                  {(control) => (
                    <Select
                      value={field.value || 'none'}
                      onValueChange={(value) => field.onChange(value === 'none' ? '' : value)}
                    >
                      <SelectTrigger id={control.id} aria-invalid={control['aria-invalid']}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">{t('parcels.form.noShop')}</SelectItem>
                        {formData.subAccounts.map((shop) => (
                          <SelectItem key={shop.id} value={shop.id}>
                            {shop.businessName}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </Field>
              )}
            />
            <Field label={t('parcels.form.orderId')} optional error={errors.orderId?.message}>
              {(control) => (
                <Input
                  {...control}
                  {...form.register('orderId')}
                  autoComplete="off"
                  maxLength={80}
                />
              )}
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Controller
              control={form.control}
              name="openingAllowed"
              render={({ field }) => (
                <ProCheck
                  label={t('parcels.form.openingAllowed')}
                  help={t('parcels.form.openingAllowedHelp')}
                  checked={field.value}
                  onChange={field.onChange}
                />
              )}
            />
            <Controller
              control={form.control}
              name="fragile"
              render={({ field }) => (
                <ProCheck
                  label={t('parcels.form.fragile')}
                  help={t('parcels.form.fragileHelp')}
                  checked={field.value}
                  onChange={field.onChange}
                />
              )}
            />
            <Controller
              control={form.control}
              name="timeSlot"
              render={({ field }) => (
                <Field label={t('parcels.form.timeSlot')} optional>
                  {(control) => (
                    <Select
                      value={field.value || 'none'}
                      onValueChange={(value) => field.onChange(value === 'none' ? '' : value)}
                    >
                      <SelectTrigger id={control.id}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">{t('parcels.form.timeSlotAny')}</SelectItem>
                        <SelectItem value="MORNING">
                          {t('parcels.form.timeSlots.MORNING')}
                        </SelectItem>
                        <SelectItem value="AFTERNOON">
                          {t('parcels.form.timeSlots.AFTERNOON')}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                </Field>
              )}
            />
          </div>
        </FormSection>
      )}

      <aside className="rounded-2xl border border-brand-200 bg-brand-50/50 p-4 text-sm dark:border-brand-500/30 dark:bg-brand-500/10">
        <h2 className="font-semibold">{t('parcels.form.reminders')}</h2>
        <ul className="mt-1 list-inside list-disc space-y-1 text-muted-foreground">
          <li>{t('parcels.form.reminderExchange')}</li>
          <li>{t('parcels.form.reminderReturn')}</li>
        </ul>
      </aside>

      <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
        {!initial && (
          <SubmitButton
            variant="outline"
            pending={isSubmitting && nextStep.current === 'new'}
            pendingLabel={t('parcels.form.saving')}
            icon={<CopyPlusIcon aria-hidden />}
            onClick={() => {
              nextStep.current = 'new';
            }}
            className="max-sm:h-11"
          >
            {t('parcels.form.saveAndNew')}
          </SubmitButton>
        )}
        {!initial && canPrint && (
          <SubmitButton
            variant="outline"
            pending={isSubmitting && nextStep.current === 'print'}
            pendingLabel={t('parcels.form.saving')}
            icon={<PrinterIcon aria-hidden />}
            onClick={() => {
              nextStep.current = 'print';
            }}
            className="max-sm:h-11"
          >
            {t('parcels.form.saveAndPrint')}
          </SubmitButton>
        )}
        <SubmitButton
          pending={isSubmitting && nextStep.current === 'open'}
          pendingLabel={t('parcels.form.saving')}
          icon={initial ? <SaveIcon aria-hidden /> : <PackageCheckIcon aria-hidden />}
          onClick={() => {
            nextStep.current = 'open';
          }}
          className="max-sm:h-11"
        >
          {initial ? t('parcels.form.save') : t('parcels.form.create')}
        </SubmitButton>
      </div>

      {/* DS-03 §4.2 : l'assurance Premium se confirme dans une fenêtre */}
      <ConfirmDialog
        open={insuranceAsk}
        onOpenChange={setInsuranceAsk}
        icon={ShieldCheckIcon}
        title={t('parcels.form.insuranceDialogTitle')}
        description={t('parcels.form.insuranceDialogText', {
          amount: formatAmount(formData.insuranceFeeMillimes, lang),
        })}
        confirmLabel={t('parcels.form.insuranceDialogConfirm')}
        pendingLabel={t('parcels.form.insuranceDialogConfirm')}
        onConfirm={async () => {
          form.setValue('insurance', true);
        }}
      />
    </form>
  );
}

/**
 * Collage Intelligent (DS-03 §4.1) : le message du client collé tel quel, analysé par le serveur
 * (`POST /parcels/smart-paste`), remplit les champs encore vides. Le marchand vérifie et enregistre
 * lui-même : rien n'est créé par l'analyse.
 */
function SmartPastePanel({ onResult }: { onResult: (result: SmartPasteResult) => void }) {
  const { t } = useTranslation('portal');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const analyze = async () => {
    const trimmedText = text.trim();
    if (trimmedText.length < 3) return;
    setBusy(true);
    try {
      onResult(await parcelsSmartPaste({ text: trimmedText }));
    } catch (caught) {
      toast.error(problemMessage(t, caught));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="space-y-3 rounded-2xl border border-dashed bg-card p-4">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <SparklesIcon className="size-4 text-brand-600" aria-hidden />
        {t('parcels.form.smartPaste')}
      </h2>
      <Field label={t('parcels.form.smartPasteLabel')} help={t('parcels.form.smartPasteHelp')}>
        {(control) => (
          <Textarea
            {...control}
            value={text}
            onChange={(event) => setText(event.target.value)}
            rows={3}
            maxLength={2000}
            placeholder={t('parcels.form.smartPastePlaceholder')}
          />
        )}
      </Field>
      <Button
        type="button"
        variant="outline"
        disabled={busy || text.trim().length < 3}
        onClick={() => void analyze()}
        className="max-sm:w-full"
      >
        <ClipboardPasteIcon aria-hidden />
        {busy ? t('parcels.form.smartPasteBusy') : t('parcels.form.smartPasteAnalyze')}
      </Button>
    </section>
  );
}

/** Case à cocher Pro (ouverture autorisée, fragile) */
function ProCheck({
  label,
  help,
  checked,
  onChange,
}: {
  label: string;
  help: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border bg-card p-3">
      <Checkbox
        checked={checked}
        onCheckedChange={(value) => onChange(value === true)}
        className="mt-0.5"
      />
      <span className="space-y-0.5">
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-muted-foreground">{help}</span>
      </span>
    </label>
  );
}
