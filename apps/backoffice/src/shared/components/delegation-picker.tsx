import { useGeoDelegationsOf, useGeoGovernorates } from '@droppex/api-client';
import { useTranslation } from 'react-i18next';
import { Combobox } from './combobox';
import { Field } from './field';

const GEO_STALE_MS = 10 * 60_000;

/**
 * Gouvernorat puis délégation de la liste officielle (décision n° 42) : la délégation se choisit
 * parmi celles du gouvernorat retenu, et changer de gouvernorat l'efface. Valeurs : identifiants.
 */
export function DelegationPicker({
  governorateId,
  delegationId,
  onChange,
  governorateError,
  delegationError,
  required,
  disabled,
}: {
  governorateId: string;
  delegationId: string;
  onChange: (value: { governorateId: string; delegationId: string }) => void;
  governorateError?: string;
  delegationError?: string;
  required?: boolean;
  disabled?: boolean;
}) {
  const { t } = useTranslation('geo');
  const governorates = useGeoGovernorates({ query: { staleTime: GEO_STALE_MS } });
  const code = governorates.data?.find((g) => g.id === governorateId)?.code ?? '';
  const delegations = useGeoDelegationsOf(code, {
    query: { enabled: Boolean(code), staleTime: GEO_STALE_MS },
  });

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <Field label={t('picker.governorate')} required={required} error={governorateError}>
        {(control) => (
          <Combobox
            control={control}
            disabled={disabled}
            value={governorateId || null}
            onChange={(id) => {
              if ((id ?? '') !== governorateId)
                onChange({ governorateId: id ?? '', delegationId: '' });
            }}
            options={(governorates.data ?? []).map((g) => ({ value: g.id, label: g.name }))}
            placeholder={governorates.isPending ? t('ui:loading') : t('picker.chooseGovernorate')}
            searchPlaceholder={t('picker.searchGovernorate')}
            emptyLabel={t('ui:noResults')}
          />
        )}
      </Field>
      <Field
        label={t('picker.delegation')}
        required={required}
        error={delegationError}
        help={code ? undefined : t('picker.governorateFirst')}
      >
        {(control) => (
          <Combobox
            control={control}
            disabled={disabled || !code}
            value={delegationId || null}
            onChange={(id) => onChange({ governorateId, delegationId: id ?? '' })}
            options={(delegations.data ?? []).map((d) => ({ value: d.id, label: d.name }))}
            placeholder={
              code && delegations.isPending ? t('ui:loading') : t('picker.chooseDelegation')
            }
            searchPlaceholder={t('picker.searchDelegation')}
            emptyLabel={t('ui:noResults')}
          />
        )}
      </Field>
    </div>
  );
}
