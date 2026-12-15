import { accountsSetPickupAddress, type Account } from '@droppex/api-client';
import { Button } from '@droppex/ui/components/button';
import { Input } from '@droppex/ui/components/input';
import { zodResolver } from '@hookform/resolvers/zod';
import { SaveIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { DelegationPicker } from '@/shared/components/delegation-picker';
import { Field } from '@/shared/components/field';
import { FormSection } from '@/shared/components/form-section';
import { ProblemAlert } from '@/shared/components/states';
import { SubmitButton } from '@/shared/components/submit-button';
import { UnsavedChangesGuard } from '@/shared/components/unsaved-changes';
import { applyServerFieldErrors, problemCode, problemMessage } from '@/shared/errors';
import { useFormErrorFocus } from '@/shared/forms/focus-first-error';
import { FEATURES } from '@/shared/permissions/permissions';
import { useCan } from '@/shared/permissions/use-can';
import { useAccountCache } from './use-account-cache';

const FIELDS = ['label', 'governorateId', 'delegationId', 'address'] as const;

/**
 * Adresse de ramassage du compte (décision n° 87), remplacée par `PUT …/pickup-address` : une seule
 * en Lite (DS-03 §1.1) ; plusieurs adresses en Pro arriveront avec l'étape 5 (DS-04 §10).
 */
export function AccountPickupTab({ account }: { account: Account }) {
  const { t } = useTranslation('accounts');
  const canWrite = useCan(FEATURES.accounts, 'WRITE');
  const cache = useAccountCache();
  const [error, setError] = useState<unknown>(null);
  const pickup = account.pickupAddresses[0];

  const schema = useMemo(
    () =>
      z.object({
        label: z.string().trim().max(80),
        governorateId: z.string().min(1, t('ui:form.required')),
        delegationId: z.string().min(1, t('ui:form.required')),
        address: z.string().trim().min(3).max(300),
      }),
    [t],
  );
  type Values = z.infer<typeof schema>;
  const values = useMemo<Values>(
    () => ({
      label: pickup?.label ?? '',
      governorateId: pickup?.governorateId ?? '',
      delegationId: pickup?.governorateId ? pickup.delegationId : '',
      address: pickup?.address ?? '',
    }),
    [pickup],
  );
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    shouldFocusError: false,
    values,
  });
  const { errors, isSubmitting, isDirty } = form.formState;
  const { formRef, focusFirstError } = useFormErrorFocus();
  const [governorateId, delegationId] = useWatch({
    control: form.control,
    name: ['governorateId', 'delegationId'],
  });

  const submit = form.handleSubmit(async (next) => {
    setError(null);
    try {
      const updated = await accountsSetPickupAddress(account.id, {
        version: account.version,
        address: next.address,
        delegationId: next.delegationId,
        label: next.label || null,
      });
      cache.store(updated);
      toast.success(t('pickup.saved'));
    } catch (caught) {
      const paths = {
        'pickupAddress.delegationId': 'delegationId',
        'pickupAddress.address': 'address',
        'pickupAddress.label': 'label',
      };
      if (applyServerFieldErrors(t, caught, form.setError, FIELDS, paths)) {
        focusFirstError();
        return;
      }
      if (problemCode(caught) === 'DELEGATION_NOT_FOUND') {
        form.setError('delegationId', { type: 'server', message: problemMessage(t, caught) });
      } else setError(caught);
      focusFirstError();
    }
  }, focusFirstError);

  return (
    <form
      ref={formRef}
      onSubmit={(event) => void submit(event)}
      noValidate
      className="max-w-4xl space-y-6"
    >
      <UnsavedChangesGuard when={isDirty} />
      {error !== null && (
        <ProblemAlert
          error={error}
          onReload={() => {
            setError(null);
            void cache.reload(account.id);
          }}
        />
      )}
      <fieldset disabled={!canWrite} className="min-w-0">
        <FormSection title={t('pickup.title')} description={t('pickup.description')}>
          <Field
            label={t('form.pickupLabel')}
            optional
            error={errors.label?.message}
            help={t('form.pickupLabelHelp')}
          >
            {(control) => (
              <Input {...control} {...form.register('label')} autoComplete="off" maxLength={80} />
            )}
          </Field>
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
          <Field label={t('form.pickupStreet')} required error={errors.address?.message}>
            {(control) => (
              <Input
                {...control}
                {...form.register('address')}
                autoComplete="off"
                maxLength={300}
              />
            )}
          </Field>
        </FormSection>
      </fieldset>
      {canWrite && (
        <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            className="max-md:h-11"
            disabled={!isDirty || isSubmitting}
            onClick={() => form.reset(values)}
          >
            {t('ui:actions.cancel')}
          </Button>
          <SubmitButton
            pending={isSubmitting}
            pendingLabel={t('ui:actions.saving')}
            icon={<SaveIcon aria-hidden />}
            disabled={!isDirty}
          >
            {t('ui:actions.save')}
          </SubmitButton>
        </div>
      )}
    </form>
  );
}
