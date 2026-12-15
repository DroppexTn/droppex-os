import { SOCIAL_NETWORKS, type Branch, type SocialNetwork } from '@droppex/api-client';
import { Button } from '@droppex/ui/components/button';
import { Input } from '@droppex/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@droppex/ui/components/select';
import { Textarea } from '@droppex/ui/components/textarea';
import { cn } from '@droppex/ui/lib/utils';
import { Building2Icon, PlusIcon, Trash2Icon, UserRoundIcon } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import {
  Controller,
  useFieldArray,
  useWatch,
  type FieldPath,
  type UseFormReturn,
} from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { isoDateInTunis } from '@droppex/i18n';
import { Combobox } from '@/shared/components/combobox';
import { DateInput } from '@/shared/components/date-input';
import { useNow } from '@/shared/hooks/use-now';
import { DelegationPicker } from '@/shared/components/delegation-picker';
import { Field, FieldSet, type FieldControlProps } from '@/shared/components/field';
import { FormSection } from '@/shared/components/form-section';
import { MoneyInput } from '@/shared/components/money-input';
import { PhoneInput } from '@/shared/components/phone-input';
import { RadioCards } from '@/shared/components/radio-cards';
import { BIRTH_DATE_SUGGESTED, type AccountFormValues } from './account-form';
import { SocialNetworkIcon } from './social-network-icon';

type Form = UseFormReturn<AccountFormValues>;

/** Agence du compte, parmi celles du périmètre (décision n° 85) */
export function BranchField({ form, branches }: { form: Form; branches: Branch[] }) {
  const { t } = useTranslation('accounts');
  return (
    <Controller
      control={form.control}
      name="branchId"
      render={({ field, fieldState }) => (
        <Field label={t('form.branch')} required error={fieldState.error?.message}>
          {(control) => (
            <Combobox
              control={control}
              value={field.value || null}
              onChange={(id) => field.onChange(id ?? '')}
              options={branches.map((branch) => ({
                value: branch.id,
                label: branch.name,
                hint: branch.code,
              }))}
              placeholder={t('form.chooseBranch')}
              searchPlaceholder={t('form.searchBranch')}
              emptyLabel={t('ui:noResults')}
            />
          )}
        </Field>
      )}
    />
  );
}

/** Identité et pièces légales (DS-07 §6.1, décisions n° 73 et 74) ; `documents` : images à joindre */
export function IdentitySection({ form, documents }: { form: Form; documents?: ReactNode }) {
  const { t } = useTranslation('accounts');
  const fiscalId = useId();
  const { errors } = form.formState;
  const fiscalType = useWatch({ control: form.control, name: 'fiscalType' });
  const today = isoDateInTunis(new Date(useNow(60_000)));
  return (
    <FormSection title={t('form.identity')} description={t('form.identityHelp')}>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Field label={t('form.ownerName')} required error={errors.ownerName?.message}>
          {(control) => (
            <Input
              {...control}
              {...form.register('ownerName')}
              autoComplete="off"
              maxLength={120}
            />
          )}
        </Field>
        <Field label={t('form.businessName')} required error={errors.businessName?.message}>
          {(control) => (
            <Input
              {...control}
              {...form.register('businessName')}
              autoComplete="off"
              maxLength={120}
            />
          )}
        </Field>
      </div>
      <FieldSet legend={t('form.fiscalType')} required error={errors.fiscalType?.message}>
        <Controller
          control={form.control}
          name="fiscalType"
          render={({ field }) => (
            <RadioCards
              id={fiscalId}
              value={field.value}
              onChange={field.onChange}
              options={[
                {
                  value: 'INDIVIDUAL',
                  icon: UserRoundIcon,
                  label: t('fiscalType.INDIVIDUAL'),
                  help: t('fiscalTypeHelp.INDIVIDUAL'),
                },
                {
                  value: 'COMPANY',
                  icon: Building2Icon,
                  label: t('fiscalType.COMPANY'),
                  help: t('fiscalTypeHelp.COMPANY'),
                },
              ]}
            />
          )}
        />
      </FieldSet>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {fiscalType === 'INDIVIDUAL' ? (
          <>
            <Field label={t('form.cin')} required error={errors.cin?.message}>
              {(control) => (
                <Input
                  {...control}
                  {...form.register('cin')}
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={8}
                  dir="ltr"
                />
              )}
            </Field>
            <Controller
              control={form.control}
              name="birthDate"
              render={({ field, fieldState }) => (
                <Field label={t('form.birthDate')} required error={fieldState.error?.message}>
                  {(control: FieldControlProps) => (
                    <DateInput
                      {...control}
                      ref={field.ref}
                      name={field.name}
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      // Décision n° 92 : le calendrier s'ouvre sur le 01/01/1990
                      suggested={BIRTH_DATE_SUGGESTED}
                      max={today}
                    />
                  )}
                </Field>
              )}
            />
          </>
        ) : (
          // Décision n° 90 : raison sociale et patente pour une personne morale seulement
          <>
            <Field
              label={t('form.legalName')}
              optional
              error={errors.legalName?.message}
              help={t('form.legalNameHelp')}
              className="md:col-span-2"
            >
              {(control) => (
                <Input
                  {...control}
                  {...form.register('legalName')}
                  autoComplete="off"
                  maxLength={160}
                />
              )}
            </Field>
            <Field label={t('form.rne')} required error={errors.rne?.message}>
              {(control) => (
                <Input
                  {...control}
                  {...form.register('rne')}
                  autoComplete="off"
                  maxLength={40}
                  dir="ltr"
                />
              )}
            </Field>
            <Field label={t('form.patente')} optional error={errors.patente?.message}>
              {(control) => (
                <Input
                  {...control}
                  {...form.register('patente')}
                  autoComplete="off"
                  maxLength={40}
                  dir="ltr"
                />
              )}
            </Field>
          </>
        )}
      </div>
      {documents}
    </FormSection>
  );
}

/** Téléphones et e-mail : le téléphone 1 et l'e-mail servent d'identifiants au propriétaire */
export function ContactSection({ form }: { form: Form }) {
  const { t } = useTranslation('accounts');
  const { errors } = form.formState;
  return (
    <FormSection title={t('form.contact')} description={t('form.contactHelp')}>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Field label={t('form.phone1')} required error={errors.phone1?.message}>
          {(control) => <PhoneInput {...control} {...form.register('phone1')} />}
        </Field>
        <Field label={t('form.phone2')} optional error={errors.phone2?.message}>
          {(control) => <PhoneInput {...control} {...form.register('phone2')} />}
        </Field>
      </div>
      <Field label={t('form.email')} required error={errors.email?.message}>
        {(control) => (
          <Input
            {...control}
            {...form.register('email')}
            type="email"
            maxLength={254}
            autoComplete="off"
            spellCheck={false}
          />
        )}
      </Field>
    </FormSection>
  );
}

/** Adresse du compte : gouvernorat, délégation de la liste officielle, code postal, adresse */
export function AddressSection({ form, children }: { form: Form; children?: ReactNode }) {
  const { t } = useTranslation('accounts');
  const { errors } = form.formState;
  const [governorateId, delegationId] = useWatch({
    control: form.control,
    name: ['governorateId', 'delegationId'],
  });
  return (
    <FormSection title={t('form.address')} description={t('form.addressHelp')}>
      <DelegationPicker
        required
        governorateId={governorateId}
        delegationId={delegationId}
        governorateError={errors.governorateId?.message}
        delegationError={errors.delegationId?.message}
        onChange={(value) => {
          const options = { shouldDirty: true, shouldValidate: form.formState.isSubmitted };
          form.setValue('governorateId', value.governorateId, options);
          form.setValue('delegationId', value.delegationId, options);
        }}
      />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_10rem]">
        <Field label={t('form.street')} required error={errors.address?.message}>
          {(control) => (
            <Input {...control} {...form.register('address')} autoComplete="off" maxLength={300} />
          )}
        </Field>
        <Field label={t('form.postalCode')} optional error={errors.postalCode?.message}>
          {(control) => (
            <Input
              {...control}
              {...form.register('postalCode')}
              inputMode="numeric"
              autoComplete="off"
              maxLength={10}
              dir="ltr"
            />
          )}
        </Field>
      </div>
      {children}
    </FormSection>
  );
}

/**
 * Tarifs (décision n° 81), facturation (DS-07 §3.1) et reversement du COD (décision n° 82).
 * L'explication du mode de facturation choisi est écrite sous le champ. En Pack Prépayé : nombre de livraisons du
 * pack, obligatoire (décision n° 97). En virement (décision n° 91) : RIB obligatoire, et `ribDocuments`
 * (zone d'envoi de la copie du RIB à la création) ; en espèces, le RIB n'est pas demandé.
 */
export function PricingSection({ form, ribDocuments }: { form: Form; ribDocuments?: ReactNode }) {
  const { t } = useTranslation('accounts');
  const { errors } = form.formState;
  const payoutMethod = useWatch({ control: form.control, name: 'payoutMethod' });
  const billingMode = useWatch({ control: form.control, name: 'billingMode' });
  const prepaid = billingMode === 'PREPAID';
  return (
    <FormSection title={t('form.pricing')} description={t('form.pricingHelp')}>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <EnumSelect
          form={form}
          name="defaultParcelSize"
          label={t('form.defaultParcelSize')}
          values={['P', 'M', 'G', 'TG']}
          labelOf={(value) => t(`parcelSize.${value}`)}
        />
        <Field label={t('form.deliveryCost')} required error={errors.deliveryCost?.message}>
          {(control) => <MoneyInput {...control} {...form.register('deliveryCost')} />}
        </Field>
        <Field label={t('form.returnCost')} required error={errors.returnCost?.message}>
          {(control) => <MoneyInput {...control} {...form.register('returnCost')} />}
        </Field>
      </div>
      <div className={cn('grid grid-cols-1 gap-4', prepaid ? 'md:grid-cols-3' : 'md:grid-cols-2')}>
        <EnumSelect
          form={form}
          name="billingMode"
          label={t('form.billingMode')}
          values={['DIRECT', 'MONTHLY', 'PREPAID']}
          labelOf={(value) => t(`billingMode.${value}`)}
          help={t(`billingModeHelp.${billingMode}`)}
        />
        {prepaid && (
          <Field
            label={t('form.prepaidBalance')}
            required
            error={errors.prepaidBalance?.message}
            help={t('form.prepaidBalanceHelp')}
          >
            {(control) => (
              <Input
                {...control}
                {...form.register('prepaidBalance')}
                inputMode="numeric"
                autoComplete="off"
                maxLength={7}
                placeholder="100"
              />
            )}
          </Field>
        )}
        <EnumSelect
          form={form}
          name="payoutMethod"
          label={t('form.payoutMethod')}
          values={['CASH', 'BANK_TRANSFER']}
          labelOf={(value) => t(`payoutMethod.${value}`)}
        />
      </div>
      {payoutMethod === 'BANK_TRANSFER' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field
            label={t('form.rib')}
            required
            error={errors.rib?.message}
            help={t('form.ribHelp')}
          >
            {(control) => (
              <Input
                {...control}
                {...form.register('rib')}
                inputMode="numeric"
                autoComplete="off"
                maxLength={26}
                dir="ltr"
                placeholder="08 008 0000123456789 53"
              />
            )}
          </Field>
          {ribDocuments}
        </div>
      )}
    </FormSection>
  );
}

/** Premier réseau de la liste pas encore utilisé (Facebook, puis Instagram…), sinon « Autre » */
function nextNetwork(links: readonly { network: SocialNetwork }[]): SocialNetwork {
  const used = new Set(links.map((link) => link.network));
  return SOCIAL_NETWORKS.find((network) => !used.has(network)) ?? 'OTHER';
}

/** Activité : type client, nature produit, réseaux sociaux (décision n° 83), note (n° 84) */
export function ActivitySection({ form }: { form: Form }) {
  const { t } = useTranslation('accounts');
  const { errors } = form.formState;
  const links = useFieldArray({ control: form.control, name: 'socialLinks' });
  // Réseau choisi de chaque ligne : l'exemple d'adresse le suit
  const linkValues = useWatch({ control: form.control, name: 'socialLinks' });
  return (
    <FormSection title={t('form.activity')} description={t('form.activityHelp')}>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <EnumSelect
          form={form}
          name="clientType"
          label={t('form.clientType')}
          values={['E_COMMERCE', 'B2B', 'C2C']}
          labelOf={(value) => t(`clientType.${value}`)}
        />
        <Field label={t('form.productNature')} optional error={errors.productNature?.message}>
          {(control) => (
            <Input
              {...control}
              {...form.register('productNature')}
              autoComplete="off"
              maxLength={500}
              placeholder={t('form.productNaturePlaceholder')}
            />
          )}
        </Field>
      </div>

      <FieldSet legend={t('form.socialLinks')} help={t('form.socialLinksHelp')}>
        {links.fields.length > 0 && (
          <ul className="space-y-3">
            {links.fields.map((link, index) => (
              <li
                key={link.id}
                className="grid grid-cols-[1fr_auto] items-start gap-2 md:grid-cols-[12rem_1fr_auto]"
              >
                <Controller
                  control={form.control}
                  name={`socialLinks.${index}.network`}
                  render={({ field, fieldState }) => (
                    <Field
                      label={t('form.network')}
                      className="max-md:col-span-1"
                      error={fieldState.error?.message}
                    >
                      {(control: FieldControlProps) => (
                        <Select value={field.value} onValueChange={field.onChange}>
                          <SelectTrigger
                            {...control}
                            ref={field.ref}
                            onBlur={field.onBlur}
                            className="w-full max-md:h-11"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {SOCIAL_NETWORKS.map((network) => (
                              <SelectItem key={network} value={network}>
                                <SocialNetworkIcon network={network} />
                                {t(`network.${network}`)}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    </Field>
                  )}
                />
                <Field
                  label={t('form.url')}
                  className="max-md:order-3 max-md:col-span-2"
                  error={errors.socialLinks?.[index]?.url?.message}
                >
                  {(control) => (
                    <Input
                      {...control}
                      {...form.register(`socialLinks.${index}.url`)}
                      type="url"
                      inputMode="url"
                      maxLength={500}
                      dir="ltr"
                      placeholder={t(`networkUrl.${linkValues[index]?.network ?? 'OTHER'}`)}
                    />
                  )}
                </Field>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="mt-6 max-md:size-11"
                  aria-label={t('form.removeLink', { index: index + 1 })}
                  onClick={() => links.remove(index)}
                >
                  <Trash2Icon aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <Button
          type="button"
          variant="outline"
          className="max-md:h-11"
          disabled={links.fields.length >= 20}
          onClick={() =>
            links.append({ network: nextNetwork(form.getValues('socialLinks')), url: '' })
          }
        >
          <PlusIcon aria-hidden />
          {t('form.addLink')}
        </Button>
      </FieldSet>

      <Field label={t('form.note')} optional error={errors.note?.message} help={t('form.noteHelp')}>
        {(control) => (
          <Textarea {...control} {...form.register('note')} rows={3} maxLength={2000} />
        )}
      </Field>
    </FormSection>
  );
}

/** Liste de valeurs fixes de l'API, libellés traduits */
function EnumSelect<N extends FieldPath<AccountFormValues>>({
  form,
  name,
  label,
  values,
  labelOf,
  help,
}: {
  form: Form;
  name: N;
  label: string;
  values: readonly string[];
  labelOf: (value: string) => string;
  help?: string;
}) {
  return (
    <Controller
      control={form.control}
      name={name}
      render={({ field, fieldState }) => (
        <Field label={label} required error={fieldState.error?.message} help={help}>
          {(control: FieldControlProps) => (
            <Select value={String(field.value)} onValueChange={field.onChange}>
              <SelectTrigger {...control} className="w-full max-md:h-11">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {values.map((value) => (
                  <SelectItem key={value} value={value}>
                    {labelOf(value)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </Field>
      )}
    />
  );
}
