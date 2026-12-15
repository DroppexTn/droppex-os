import { accountsUpdate, type Account } from '@droppex/api-client';
import { isoDateInTunis } from '@droppex/i18n';
import { Button } from '@droppex/ui/components/button';
import { zodResolver } from '@hookform/resolvers/zod';
import { SaveIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useMe } from '@/shared/auth/use-me';
import { ProblemAlert } from '@/shared/components/states';
import { SubmitButton } from '@/shared/components/submit-button';
import { UnsavedChangesGuard } from '@/shared/components/unsaved-changes';
import { applyServerFieldErrors, problemCode, problemMessage } from '@/shared/errors';
import { useFormErrorFocus } from '@/shared/forms/focus-first-error';
import { useActiveBranch } from '@/shared/hooks/use-branches';
import { useNow } from '@/shared/hooks/use-now';
import { FEATURES } from '@/shared/permissions/permissions';
import { useCan } from '@/shared/permissions/use-can';
import {
  ActivitySection,
  AddressSection,
  BranchField,
  ContactSection,
  IdentitySection,
  PricingSection,
} from './account-fields';
import { SalesRepField } from './sales-rep-field';
import {
  accountSchema,
  CODE_TO_FIELD,
  fromAccount,
  SERVER_FIELDS,
  SERVER_PATHS,
  updateBody,
  type AccountFormValues,
} from './account-form';
import { useAccountCache } from './use-account-cache';

/**
 * Fiche d'un compte client, modifiable avec `accounts` Édition (`PATCH /accounts/{id}`) : seuls
 * les champs changés partent, avec la version lue. L'offre ne change pas ici (AV-34).
 */
export function AccountInfoTab({ account }: { account: Account }) {
  const { t } = useTranslation('accounts');
  const me = useMe();
  const canWrite = useCan(FEATURES.accounts, 'WRITE');
  // Décision n° 93 : changer le commercial responsable demande Validation
  const canChooseSalesRep = useCan(FEATURES.accounts, 'APPROVE');
  const cache = useAccountCache();
  const now = useNow(60_000);
  const { options: branches } = useActiveBranch(me);
  const [error, setError] = useState<unknown>(null);

  const today = isoDateInTunis(new Date(now));
  // Décision n° 91 : passer en virement demande d'abord une pièce RIB jointe au compte
  const missingRibDocument =
    account.payoutMethod !== 'BANK_TRANSFER' && !account.documents.some((d) => d.kind === 'RIB');
  const schema = useMemo(
    () => accountSchema(t, 'edit', today, missingRibDocument),
    [t, today, missingRibDocument],
  );
  const values = useMemo(() => fromAccount(account), [account]);
  const form = useForm<AccountFormValues>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    shouldFocusError: false,
    // Nouvelle version lue (enregistrement, rechargement) : le formulaire la reprend
    values,
  });
  const { isSubmitting, isDirty } = form.formState;
  const { formRef, focusFirstError } = useFormErrorFocus();

  const submit = form.handleSubmit(async (next) => {
    setError(null);
    const body = updateBody(next, account);
    if (!body) {
      form.reset(values);
      return;
    }
    try {
      const updated = await accountsUpdate(account.id, body);
      cache.store(updated);
      toast.success(t('saved'));
    } catch (caught) {
      // Type fiscal changé sans les images de la nouvelle pièce (décision n° 88), passage en
      // virement sans pièce RIB (décision n° 91)
      const paths = {
        ...SERVER_PATHS,
        'documents.CIN': 'fiscalType',
        'documents.PATENTE_RNE': 'fiscalType',
        'documents.RIB': 'payoutMethod',
      };
      if (applyServerFieldErrors(t, caught, form.setError, SERVER_FIELDS, paths)) {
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
      {/* Sans le droit d'édition : la fiche se lit, aucun champ ne se modifie */}
      <fieldset disabled={!canWrite} className="min-w-0 space-y-6">
        <section className="space-y-4 rounded-2xl border bg-card p-5 shadow-xs">
          <BranchField form={form} branches={branches} />
          <SalesRepField
            form={form}
            mode="edit"
            canChoose={canChooseSalesRep}
            currentName={account.salesRep?.name}
          />
        </section>
        <IdentitySection form={form} />
        <ContactSection form={form} />
        <AddressSection form={form} />
        <PricingSection form={form} />
        <ActivitySection form={form} />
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
