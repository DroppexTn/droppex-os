import { accountsCreate, getAccountsGetQueryKey, useAccountsDefaults } from '@droppex/api-client';
import { IdempotencyAttempt, idempotent } from '@droppex/api-client/http';
import { isoDateInTunis } from '@droppex/i18n';
import { Button } from '@droppex/ui/components/button';
import { Checkbox } from '@droppex/ui/components/checkbox';
import { Input } from '@droppex/ui/components/input';
import { Label } from '@droppex/ui/components/label';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { CopyIcon, MailIcon, RocketIcon, StoreIcon, UserPlusIcon } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { API_PATHS, invalidatePaths } from '@/shared/api/invalidate';
import { useMe } from '@/shared/auth/use-me';
import {
  CredentialsShareDialog,
  type SharedCredentials,
} from '@/shared/components/credentials-share-dialog';
import { DelegationPicker } from '@/shared/components/delegation-picker';
import { Field, FieldSet } from '@/shared/components/field';
import { FormSection, FormSubsection } from '@/shared/components/form-section';
import { PageHeader } from '@/shared/components/page-header';
import { RadioCards } from '@/shared/components/radio-cards';
import { ProblemAlert } from '@/shared/components/states';
import { SubmitButton } from '@/shared/components/submit-button';
import { UnsavedChangesGuard } from '@/shared/components/unsaved-changes';
import { applyServerFieldErrors, problemCode, problemMessage } from '@/shared/errors';
import { useFormErrorFocus } from '@/shared/forms/focus-first-error';
import { useActiveBranch } from '@/shared/hooks/use-branches';
import { useNow } from '@/shared/hooks/use-now';
import { FEATURES } from '@/shared/permissions/permissions';
import { useCan } from '@/shared/permissions/use-can';
import { millimesToInput } from '@/shared/money';
import {
  ActivitySection,
  AddressSection,
  BranchField,
  ContactSection,
  IdentitySection,
  PricingSection,
} from './account-fields';
import {
  accountSchema,
  CODE_TO_FIELD,
  createBody,
  effectiveDelivery,
  DOCUMENT_KINDS_FOR,
  DOCUMENTS_PER_KIND_MAX,
  EMPTY_ACCOUNT,
  REQUIRED_DOCUMENT,
  SERVER_FIELDS,
  SERVER_PATHS,
  type AccountFormValues,
} from './account-form';
import { credentialsMessage } from './credentials-message';
import { DocumentDropzone } from './document-dropzone';
import { SalesRepField } from './sales-rep-field';
import { fileIdsByKind, useDocumentUploads } from './use-document-uploads';

/**
 * Création d'un compte client avec son adresse de ramassage, ses pièces légales et son
 * propriétaire (DS-07 §6.1 ; décisions n° 70 à 88, `POST /accounts`).
 */
export function AccountCreatePage() {
  const { t } = useTranslation('accounts');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const me = useMe();
  const now = useNow(60_000);
  const offerId = useId();
  const deliveryId = useId();
  const pickupSameId = useId();
  const { options: branches } = useActiveBranch(me);
  const [error, setError] = useState<unknown>(null);
  const [created, setCreated] = useState<string | null>(null);
  const [shared, setShared] = useState<SharedCredentials | null>(null);
  // Même clé tant que l'issue est inconnue : double envoi ou reprise après coupure = un seul compte (DAT §12)
  const [attempt] = useState(() => new IdempotencyAttempt());

  const today = isoDateInTunis(new Date(now));
  // Décision n° 93 : avec Validation, le commercial responsable se choisit (obligatoire)
  const canChooseSalesRep = useCan(FEATURES.accounts, 'APPROVE');
  const schema = useMemo(
    () => accountSchema(t, 'create', today, false, canChooseSalesRep),
    [t, today, canChooseSalesRep],
  );
  const form = useForm<AccountFormValues>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    // Premier champ en erreur dans l'ordre de la page (`useFormErrorFocus`)
    shouldFocusError: false,
    defaultValues: EMPTY_ACCOUNT,
  });
  const { errors, isSubmitting, isDirty } = form.formState;
  const { formRef, focusFirstError } = useFormErrorFocus();

  // Les images envoyées alimentent le champ `documents` du formulaire
  const uploads = useDocumentUploads((list) =>
    form.setValue('documents', fileIdsByKind(list), {
      shouldDirty: true,
      shouldValidate: form.formState.isSubmitted,
    }),
  );

  // Valeurs proposées (décision n° 92, paramètres du serveur) : agence par défaut (Sousse) si elle
  // est dans le périmètre, sinon la seule agence du périmètre ; coûts de livraison et de retour.
  // Posées comme valeurs de départ : le formulaire n'est pas « modifié » pour autant.
  const { data: defaults } = useAccountsDefaults();
  const defaultBranch =
    branches.length === 1
      ? branches[0]!.id
      : (branches.find((branch) => branch.code === defaults?.branchCode)?.id ?? null);
  useEffect(() => {
    if (defaultBranch && !form.getValues('branchId')) {
      form.resetField('branchId', { defaultValue: defaultBranch });
    }
  }, [defaultBranch, form]);
  useEffect(() => {
    if (!defaults) return;
    const costs = {
      deliveryCost: defaults.deliveryCostMillimes,
      returnCost: defaults.returnCostMillimes,
      // Décision n° 99 : suppléments de taille Moyen et Grand proposés (+3 DT, +6 DT)
      mediumSupplement: defaults.mediumSupplementMillimes,
      largeSupplement: defaults.largeSupplementMillimes,
    } as const;
    for (const [field, millimes] of Object.entries(costs) as [keyof typeof costs, number][]) {
      if (!form.getValues(field))
        form.resetField(field, { defaultValue: millimesToInput(millimes) });
    }
  }, [defaults, form]);

  useEffect(() => {
    if (created && !shared) void navigate(`/accounts/${created}`, { replace: true });
  }, [created, shared, navigate]);

  const [fiscalType, pickupSame, pickupGovernorateId, pickupDelegationId, email, delivery] =
    useWatch({
      control: form.control,
      name: [
        'fiscalType',
        'pickupSame',
        'pickupAddress.governorateId',
        'pickupAddress.delegationId',
        'email',
        'credentialsDelivery',
      ],
    });
  // Décision n° 98 : sans e-mail, les accès ne peuvent être que copiés
  const hasEmail = email.trim() !== '';
  const shownDelivery = effectiveDelivery({ email, credentialsDelivery: delivery });
  const requiredKind = REQUIRED_DOCUMENT[fiscalType];
  // La pièce exigée d'abord ; une personne physique n'a que la CIN (décision n° 90)
  const kinds = DOCUMENT_KINDS_FOR[fiscalType];

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    if (uploads.busy) {
      toast.info(t('documents.waitUploads'));
      return;
    }
    try {
      const result = await accountsCreate(createBody(values), idempotent(attempt.key()));
      attempt.settle();
      queryClient.setQueryData(getAccountsGetQueryKey(result.account.id), result.account);
      await invalidatePaths(queryClient, API_PATHS.accounts);
      if (result.password) {
        toast.success(t('created', { name: result.account.businessName }));
        setShared({
          title: t('credentials.title', { name: result.account.businessName }),
          message: credentialsMessage(result.account, result.password),
          phone: result.account.phone1,
        });
      } else {
        toast.success(t('createdEmail', { email: result.account.email }));
      }
      setCreated(result.account.id);
    } catch (caught) {
      attempt.settle(caught);
      if (applyServerFieldErrors(t, caught, form.setError, SERVER_FIELDS, SERVER_PATHS)) {
        focusFirstError();
        return;
      }
      const field = CODE_TO_FIELD[problemCode(caught)];
      if (field) form.setError(field, { type: 'server', message: problemMessage(t, caught) });
      else setError(caught);
      focusFirstError();
    }
  }, focusFirstError);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <UnsavedChangesGuard when={isDirty && created === null} />
      <PageHeader
        title={t('createTitle')}
        documentTitle={t('createTitle')}
        description={t('createDescription')}
        breadcrumbs={[
          { label: t('nav:groups.commercial') },
          { label: t('title'), to: '/accounts' },
          { label: t('createTitle') },
        ]}
      />
      <form ref={formRef} onSubmit={(event) => void submit(event)} noValidate className="space-y-6">
        {error !== null && <ProblemAlert error={error} />}

        <FormSection title={t('form.offerAndBranch')} description={t('form.offerAndBranchHelp')}>
          <FieldSet legend={t('form.offer')} required>
            <Controller
              control={form.control}
              name="offer"
              render={({ field }) => (
                <RadioCards
                  id={offerId}
                  value={field.value}
                  onChange={field.onChange}
                  options={[
                    {
                      value: 'LITE',
                      icon: StoreIcon,
                      label: t('offer.LITE'),
                      help: t('offerHelp.LITE'),
                    },
                    {
                      value: 'PRO',
                      icon: RocketIcon,
                      label: t('offer.PRO'),
                      help: t('offerHelp.PRO'),
                    },
                  ]}
                />
              )}
            />
          </FieldSet>
          <BranchField form={form} branches={branches} />
          <SalesRepField form={form} mode="create" canChoose={canChooseSalesRep} />
        </FormSection>

        <IdentitySection
          form={form}
          documents={
            <FormSubsection title={t('documents.title')} description={t('documents.help')}>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {kinds.map((kind) => (
                  <DocumentDropzone
                    key={kind}
                    kind={kind}
                    required={kind === requiredKind}
                    uploads={uploads.uploads.filter((u) => u.kind === kind)}
                    max={DOCUMENTS_PER_KIND_MAX}
                    error={errors.documents?.[kind]?.message}
                    onAdd={(files, room) => uploads.add(kind, files, room)}
                    onRemove={uploads.remove}
                  />
                ))}
              </div>
            </FormSubsection>
          }
        />

        <ContactSection form={form} />

        <AddressSection form={form}>
          <FormSubsection title={t('form.pickup')} description={t('form.pickupHelp')}>
            <Controller
              control={form.control}
              name="pickupSame"
              render={({ field }) => (
                <div className="flex min-h-11 items-center gap-3">
                  <Checkbox
                    id={pickupSameId}
                    checked={field.value}
                    onCheckedChange={(checked) => field.onChange(checked === true)}
                  />
                  <Label htmlFor={pickupSameId} className="text-sm font-normal">
                    {t('form.pickupSame')}
                  </Label>
                </div>
              )}
            />
            <Field
              label={t('form.pickupLabel')}
              optional
              error={errors.pickupAddress?.label?.message}
              help={t('form.pickupLabelHelp')}
            >
              {(control) => (
                <Input
                  {...control}
                  {...form.register('pickupAddress.label')}
                  autoComplete="off"
                  maxLength={80}
                />
              )}
            </Field>
            {!pickupSame && (
              <>
                <DelegationPicker
                  required
                  governorateId={pickupGovernorateId}
                  delegationId={pickupDelegationId}
                  governorateError={errors.pickupAddress?.governorateId?.message}
                  delegationError={errors.pickupAddress?.delegationId?.message}
                  onChange={(value) => {
                    const options = {
                      shouldDirty: true,
                      shouldValidate: form.formState.isSubmitted,
                    };
                    form.setValue('pickupAddress.governorateId', value.governorateId, options);
                    form.setValue('pickupAddress.delegationId', value.delegationId, options);
                  }}
                />
                <Field
                  label={t('form.pickupStreet')}
                  required
                  error={errors.pickupAddress?.address?.message}
                >
                  {(control) => (
                    <Input
                      {...control}
                      {...form.register('pickupAddress.address')}
                      autoComplete="off"
                      maxLength={300}
                    />
                  )}
                </Field>
              </>
            )}
          </FormSubsection>
        </AddressSection>

        <PricingSection
          form={form}
          ribDocuments={
            <DocumentDropzone
              kind="RIB"
              required
              uploads={uploads.uploads.filter((u) => u.kind === 'RIB')}
              max={DOCUMENTS_PER_KIND_MAX}
              error={errors.documents?.RIB?.message}
              onAdd={(files, room) => uploads.add('RIB', files, room)}
              onRemove={uploads.remove}
            />
          }
        />
        <ActivitySection form={form} />

        <FormSection title={t('form.access')} description={t('form.accessHelp')}>
          <Controller
            control={form.control}
            name="credentialsDelivery"
            render={({ field }) => (
              <RadioCards
                id={deliveryId}
                value={shownDelivery}
                onChange={field.onChange}
                options={[
                  {
                    value: 'EMAIL',
                    icon: MailIcon,
                    label: t('delivery.EMAIL'),
                    help: hasEmail ? t('deliveryHelp.EMAIL') : t('deliveryHelp.EMAIL_MISSING'),
                    disabled: !hasEmail,
                  },
                  {
                    value: 'COPY',
                    icon: CopyIcon,
                    label: t('delivery.COPY'),
                    help: t('deliveryHelp.COPY'),
                  },
                ]}
              />
            )}
          />
        </FormSection>

        <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
          <Button asChild variant="outline" className="max-md:h-11">
            <Link to="/accounts">{t('ui:actions.cancel')}</Link>
          </Button>
          <SubmitButton
            pending={isSubmitting || uploads.busy}
            pendingLabel={uploads.busy ? t('documents.uploading') : t('form.creating')}
            icon={<UserPlusIcon aria-hidden />}
          >
            {t('form.create')}
          </SubmitButton>
        </div>
      </form>

      <CredentialsShareDialog shared={shared} onClose={() => setShared(null)} />
    </div>
  );
}
