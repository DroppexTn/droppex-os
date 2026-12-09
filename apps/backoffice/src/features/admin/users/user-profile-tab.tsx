import { adminUsersUpdate, type AdminUser } from '@droppex/api-client';
import { AdminUsersUpdateBody } from '@droppex/api-client/zod';
import { APP_LANGUAGES, type Language } from '@droppex/i18n';
import { Input } from '@droppex/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@droppex/ui/components/select';
import { zodResolver } from '@hookform/resolvers/zod';
import { SaveIcon } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { Field } from '@/shared/components/field';
import { FormSection } from '@/shared/components/form-section';
import { ProblemAlert } from '@/shared/components/states';
import { SubmitButton } from '@/shared/components/submit-button';
import { applyServerFieldErrors, problemCode, problemMessage } from '@/shared/errors';
import { FEATURES } from '@/shared/permissions/permissions';
import { useCan } from '@/shared/permissions/use-can';
import { PhoneInput } from './phone-input';
import { useUserCache } from './use-user-cache';

const LANGUAGES: Record<AdminUser['audience'], readonly Language[]> = {
  STAFF: APP_LANGUAGES.backoffice,
  DRIVER: APP_LANGUAGES.driver,
};

/** Profil du compte (`PATCH /admin/users/{id}`, niveau Édition). */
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
          displayName: AdminUsersUpdateBody.shape.displayName.unwrap(),
          email: z.union([z.literal(''), z.email()]),
          phone: z.union([z.literal(''), z.string().regex(/^\d{8}$/)]),
          locale: z.enum(['fr', 'en', 'ar']),
        })
        .refine((values) => values.email || values.phone, {
          path: ['email'],
          message: t('users.form.identifierRequired'),
        }),
    [t],
  );
  type Values = z.infer<typeof schema>;
  const defaults = (source: AdminUser): Values => ({
    displayName: source.displayName,
    email: source.email ?? '',
    phone: source.phone?.replace(/^\+216/, '') ?? '',
    locale: source.locale,
  });
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    defaultValues: defaults(user),
  });
  const { errors, isSubmitting, isDirty, dirtyFields } = form.formState;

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
        ...(dirtyFields.locale && { locale: values.locale }),
      });
      cache.store(updated);
      form.reset(defaults(updated));
      toast.success(t('users.saved'));
    } catch (caught) {
      const code = problemCode(caught);
      if (
        code === 'USER_IDENTIFIER_TAKEN' ||
        code === 'MFA_EMAIL_REQUIRED' ||
        code === 'USER_IDENTIFIER_REQUIRED'
      ) {
        form.setError('email', { type: 'server', message: problemMessage(t, caught) });
        return;
      }
      if (!applyServerFieldErrors(t, caught, form.setError, ['displayName', 'email', 'phone'])) {
        setError(caught);
      }
    }
  });

  return (
    <form onSubmit={(event) => void submit(event)} noValidate className="max-w-4xl">
      <FormSection
        title={t('users.form.identity')}
        description={
          readOnly ? t(self ? 'users.self.short' : 'users.readOnly') : t('users.form.profileHelp')
        }
      >
        {error !== null && (
          <ProblemAlert error={error} onReload={() => void cache.reload(user.id)} />
        )}
        <fieldset disabled={readOnly} className="space-y-4">
          <Field label={t('users.form.displayName')} required error={errors.displayName?.message}>
            {(control) => <Input {...control} {...form.register('displayName')} />}
          </Field>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field
              label={t('users.form.email')}
              error={errors.email?.message}
              help={t('users.form.emailHelp')}
            >
              {(control) => (
                <Input {...control} {...form.register('email')} type="email" spellCheck={false} />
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
          <Field label={t('users.form.locale')}>
            {(control) => (
              <Controller
                control={form.control}
                name="locale"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange} disabled={readOnly}>
                    <SelectTrigger id={control.id} className="w-full md:w-64">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {LANGUAGES[user.audience].map((language) => (
                        <SelectItem key={language} value={language} lang={language}>
                          {t(`common:languages.${language}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            )}
          </Field>
        </fieldset>
        {!readOnly && (
          <div className="flex justify-end border-t pt-4">
            <SubmitButton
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
