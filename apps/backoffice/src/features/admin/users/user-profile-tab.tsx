import { adminUsersUpdate, type AdminUser } from '@droppex/api-client';
import { AdminUsersUpdateBody } from '@droppex/api-client/zod';
import { Input } from '@droppex/ui/components/input';
import { zodResolver } from '@hookform/resolvers/zod';
import { SaveIcon } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { Field } from '@/shared/components/field';
import { FormSection } from '@/shared/components/form-section';
import { ProblemAlert } from '@/shared/components/states';
import { SubmitButton } from '@/shared/components/submit-button';
import { applyServerFieldErrors, problemCode, problemMessage } from '@/shared/errors';
import { useFormErrorFocus } from '@/shared/forms/focus-first-error';
import { trimmed } from '@/shared/forms/trimmed';
import { FEATURES } from '@/shared/permissions/permissions';
import { useCan } from '@/shared/permissions/use-can';
import { PhoneInput } from '@/shared/components/phone-input';
import { useIdentifierErrors } from './use-identifier-errors';
import { useUserCache } from './use-user-cache';

/**
 * Profil du compte (`PATCH /admin/users/{id}`, niveau Édition). La langue n'y figure pas : chaque
 * personne la choisit elle-même (pilule de préférences, Mon compte).
 */
export function UserProfileTab({ user, self }: { user: AdminUser; self: boolean }) {
  const { t } = useTranslation('access');
  const canWrite = useCan(FEATURES.access, 'WRITE');
  const readOnly = !canWrite || self;
  const cache = useUserCache();
  const [error, setError] = useState<unknown>(null);

  const schema = useMemo(
    () =>
      z
        .object({
          displayName: trimmed(AdminUsersUpdateBody.shape.displayName.unwrap()),
          email: z.union([z.literal(''), z.email()]),
          phone: z.union([z.literal(''), z.string().regex(/^\d{8}$/)]),
        })
        .superRefine((values, ctx) => {
          // Décision n° 50 : l'un ou l'autre ; les deux champs en rouge
          if (values.email || values.phone) return;
          for (const path of ['email', 'phone'] as const) {
            ctx.addIssue({
              code: 'custom',
              path: [path],
              message: t('users.form.identifierRequired'),
            });
          }
        }),
    [t],
  );
  type Values = z.infer<typeof schema>;
  const defaults = (source: AdminUser): Values => ({
    displayName: source.displayName,
    email: source.email ?? '',
    phone: source.phone?.replace(/^\+216/, '') ?? '',
  });
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    shouldFocusError: false,
    defaultValues: defaults(user),
  });
  const { errors, isSubmitting, isDirty, dirtyFields } = form.formState;
  const { formRef, focusFirstError } = useFormErrorFocus();
  const [email, phone] = useWatch({ control: form.control, name: ['email', 'phone'] });
  useIdentifierErrors(form, email, phone);

  // Nouvelle version reçue (autre onglet, autre personne) : formulaire remis à jour s'il est intact
  useEffect(() => {
    if (!form.formState.isDirty) form.reset(defaults(user));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      const updated = await adminUsersUpdate(user.id, {
        version: user.version,
        ...(dirtyFields.displayName && { displayName: values.displayName }),
        ...(dirtyFields.email && { email: values.email || null }),
        ...(dirtyFields.phone && { phone: values.phone ? `+216${values.phone}` : null }),
      });
      cache.store(updated);
      form.reset(defaults(updated));
      toast.success(t('users.saved'));
    } catch (caught) {
      // E-mail ou téléphone pris, identifiant manquant : `errors[]` nomme le champ
      if (!applyServerFieldErrors(t, caught, form.setError, ['displayName', 'email', 'phone'])) {
        if (problemCode(caught) === 'MFA_EMAIL_REQUIRED') {
          form.setError('email', { type: 'server', message: problemMessage(t, caught) });
        } else setError(caught);
      }
      focusFirstError();
    }
  }, focusFirstError);

  return (
    <form ref={formRef} onSubmit={(event) => void submit(event)} noValidate className="max-w-4xl">
      <FormSection
        title={t('users.form.identity')}
        description={
          readOnly ? t(self ? 'users.self.short' : 'users.readOnly') : t('users.form.profileHelp')
        }
      >
        {error !== null && (
          <ProblemAlert
            error={error}
            onReload={() => {
              // VERSION_CONFLICT : saisie abandonnée, le formulaire suit la version relue
              setError(null);
              form.reset(defaults(user));
              void cache.reload(user.id);
            }}
          />
        )}
        <fieldset disabled={readOnly} className="space-y-4">
          <Field label={t('users.form.displayName')} required error={errors.displayName?.message}>
            {(control) => <Input {...control} {...form.register('displayName')} maxLength={120} />}
          </Field>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field
              label={t('users.form.email')}
              error={errors.email?.message}
              help={t('users.form.emailHelp')}
            >
              {(control) => (
                <Input
                  {...control}
                  {...form.register('email')}
                  type="email"
                  spellCheck={false}
                  maxLength={254}
                />
              )}
            </Field>
            <Field
              label={t('users.form.phone')}
              error={errors.phone?.message}
              help={t('users.form.phoneHelp')}
            >
              {(control) => <PhoneInput {...control} {...form.register('phone')} />}
            </Field>
          </div>
        </fieldset>
        {!readOnly && (
          <div className="flex justify-end border-t pt-4">
            <SubmitButton
              className="w-full sm:w-auto"
              pending={isSubmitting}
              pendingLabel={t('ui:actions.saving')}
              disabled={!isDirty}
              icon={<SaveIcon aria-hidden />}
            >
              {t('ui:actions.save')}
            </SubmitButton>
          </div>
        )}
      </FormSection>
    </form>
  );
}
