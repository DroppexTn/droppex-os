import { useAccountsSalesReps } from '@droppex/api-client';
import { Input } from '@droppex/ui/components/input';
import { useEffect, useMemo } from 'react';
import { Controller, useWatch, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useMe } from '@/shared/auth/use-me';
import { Combobox, type ComboboxOption } from '@/shared/components/combobox';
import { Field } from '@/shared/components/field';
import type { AccountFormValues } from './account-form';

/**
 * Commercial responsable du compte (décision n° 93). Avec `accounts` Validation : choix parmi les
 * commerciaux qui couvrent l'agence du compte (obligatoire à la création). Sinon, lecture seule :
 * à la création, le commercial connecté l'est d'office.
 */
export function SalesRepField({
  form,
  mode,
  canChoose,
  currentName,
}: {
  form: UseFormReturn<AccountFormValues>;
  mode: 'create' | 'edit';
  canChoose: boolean;
  /** Nom du responsable enregistré (fiche) */
  currentName?: string | null;
}) {
  const { t } = useTranslation('accounts');
  const me = useMe();
  const { data: reps = [] } = useAccountsSalesReps({ query: { enabled: canChoose } });
  const [branchId, salesRepId] = useWatch({
    control: form.control,
    name: ['branchId', 'salesRepId'],
  });
  const eligible = useMemo(
    () => reps.filter((rep) => rep.global || (branchId !== '' && rep.branchIds.includes(branchId))),
    [reps, branchId],
  );

  // Agence changée à la main : un responsable qui ne la couvre plus est retiré
  const branchChanged = form.getFieldState('branchId', form.formState).isDirty;
  useEffect(() => {
    if (!canChoose || reps.length === 0 || !branchChanged) return;
    const current = form.getValues('salesRepId');
    if (current && !eligible.some((rep) => rep.id === current)) {
      form.setValue('salesRepId', '', { shouldDirty: true });
    }
  }, [canChoose, reps.length, eligible, branchChanged, form]);

  if (!canChoose) {
    const name = mode === 'create' ? me.displayName : (currentName ?? t('form.noSalesRep'));
    return (
      <Field
        label={t('form.salesRep')}
        help={mode === 'create' ? t('form.salesRepSelf') : t('form.salesRepLocked')}
      >
        {(control) => <Input {...control} readOnly value={name} />}
      </Field>
    );
  }

  const options: ComboboxOption[] = eligible.map((rep) => ({ value: rep.id, label: rep.name }));
  // Responsable enregistré qui n'est plus admis (rôle retiré, agence changée) : affiché quand même
  if (salesRepId && !options.some((option) => option.value === salesRepId)) {
    options.unshift({
      value: salesRepId,
      label: currentName ?? t('form.salesRepRemoved'),
      disabled: true,
    });
  }

  return (
    <Controller
      control={form.control}
      name="salesRepId"
      render={({ field, fieldState }) => (
        <Field
          label={t('form.salesRep')}
          required={mode === 'create'}
          error={fieldState.error?.message}
        >
          {(control) => (
            <Combobox
              control={control}
              value={field.value || null}
              onChange={(id) => field.onChange(id ?? '')}
              options={options}
              placeholder={t('form.chooseSalesRep')}
              searchPlaceholder={t('form.searchSalesRep')}
              emptyLabel={branchId ? t('form.noEligibleSalesRep') : t('form.chooseBranchFirst')}
            />
          )}
        </Field>
      )}
    />
  );
}
