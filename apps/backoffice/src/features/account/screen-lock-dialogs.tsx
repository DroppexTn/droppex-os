import { screenLockDisable, screenLockSetPin } from '@droppex/api-client';
import { ScreenLockDisableBody, ScreenLockSetPinBody } from '@droppex/api-client/zod';
import { Button } from '@droppex/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@droppex/ui/components/dialog';
import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRoundIcon, LockKeyholeOpenIcon } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { Field } from '@/shared/components/field';
import { PasswordInput } from '@/shared/components/password-input';
import { PinInput } from '@/shared/components/pin-input';
import { ProblemAlert } from '@/shared/components/states';
import { SubmitButton } from '@/shared/components/submit-button';
import { applyServerFieldErrors } from '@/shared/errors';
import { useFormErrorFocus } from '@/shared/forms/focus-first-error';

const PinFormSchema = ScreenLockSetPinBody.extend({ confirmPin: z.string() }).refine(
  (values) => values.pin === values.confirmPin,
  { path: ['confirmPin'], params: { mismatch: true } },
);
type PinFormValues = z.input<typeof PinFormSchema>;
const PIN_FIELDS = ['pin', 'confirmPin', 'currentPassword'] as const;

/**
 * Choisir ou changer son code PIN (décision n° 101) : PIN, confirmation et mot de passe actuel.
 * Activer le verrouillage passe par ici : un verrouillage activé a toujours un PIN.
 */
export function PinDialog({
  open,
  mode,
  onClose,
  onSaved,
}: {
  open: boolean;
  mode: 'enable' | 'change';
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { t } = useTranslation('lock');
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {mode === 'enable' ? t('pinDialog.enableTitle') : t('pinDialog.changeTitle')}
          </DialogTitle>
          <DialogDescription>{t('pinDialog.description')}</DialogDescription>
        </DialogHeader>
        {open && <PinForm mode={mode} onClose={onClose} onSaved={onSaved} />}
      </DialogContent>
    </Dialog>
  );
}

function PinForm({
  mode,
  onClose,
  onSaved,
}: {
  mode: 'enable' | 'change';
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { t } = useTranslation('lock');
  const [error, setError] = useState<unknown>(null);
  const form = useForm<PinFormValues>({
    resolver: zodResolver(PinFormSchema),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    shouldFocusError: false,
    defaultValues: { pin: '', confirmPin: '', currentPassword: '' },
  });
  const { formRef, focusFirstError } = useFormErrorFocus();
  const { errors, isSubmitting } = form.formState;

  const submit = form.handleSubmit(async ({ pin, currentPassword }) => {
    setError(null);
    try {
      await screenLockSetPin({ pin, currentPassword });
      await onSaved();
    } catch (caught) {
      if (!applyServerFieldErrors(t, caught, form.setError, PIN_FIELDS)) setError(caught);
      if (form.getFieldState('currentPassword').error)
        form.resetField('currentPassword', {
          keepError: true,
        });
      focusFirstError();
    }
  }, focusFirstError);

  // Erreurs du navigateur : « 4 chiffres » plutôt que le message générique du format
  const pinError = (field: 'pin' | 'confirmPin') => {
    const fieldError = errors[field];
    if (!fieldError) return undefined;
    if (fieldError.type === 'server') return fieldError.message;
    if (field === 'confirmPin' && fieldError.type === 'custom') return t('pinDialog.mismatch');
    return t('pinDialog.required');
  };

  return (
    <form ref={formRef} onSubmit={(event) => void submit(event)} noValidate className="space-y-4">
      {error !== null && <ProblemAlert error={error} />}
      <div className="grid gap-4">
        <Field label={t('pinDialog.pin')} required error={pinError('pin')}>
          {(control) => (
            <Controller
              control={form.control}
              name="pin"
              render={({ field }) => (
                <PinInput
                  {...control}
                  onComplete={() => form.setFocus('confirmPin')}
                  name={field.name}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  inputRef={field.ref}
                />
              )}
            />
          )}
        </Field>
        <Field label={t('pinDialog.confirm')} required error={pinError('confirmPin')}>
          {(control) => (
            <Controller
              control={form.control}
              name="confirmPin"
              render={({ field }) => (
                <PinInput
                  {...control}
                  onComplete={() => form.setFocus('currentPassword')}
                  name={field.name}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  inputRef={field.ref}
                />
              )}
            />
          )}
        </Field>
      </div>
      <Field
        label={t('pinDialog.currentPassword')}
        required
        help={t('pinDialog.currentPasswordHelp')}
        error={errors.currentPassword?.message}
      >
        {(control) => (
          <PasswordInput
            {...control}
            {...form.register('currentPassword')}
            autoComplete="current-password"
          />
        )}
      </Field>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose}>
          {t('ui:actions.cancel')}
        </Button>
        <SubmitButton
          pending={isSubmitting}
          pendingLabel={t('ui:actions.saving')}
          icon={<KeyRoundIcon aria-hidden />}
        >
          {mode === 'enable' ? t('pinDialog.enable') : t('pinDialog.save')}
        </SubmitButton>
      </DialogFooter>
    </form>
  );
}

type DisableFormValues = z.input<typeof ScreenLockDisableBody>;

/** Désactiver le verrouillage (mot de passe actuel exigé ; le PIN est gardé, décision n° 101). */
export function DisableScreenLockDialog({
  open,
  onClose,
  onDisabled,
}: {
  open: boolean;
  onClose: () => void;
  onDisabled: () => Promise<void>;
}) {
  const { t } = useTranslation('lock');
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('disableDialog.title')}</DialogTitle>
          <DialogDescription>{t('disableDialog.description')}</DialogDescription>
        </DialogHeader>
        {open && <DisableForm onClose={onClose} onDisabled={onDisabled} />}
      </DialogContent>
    </Dialog>
  );
}

function DisableForm({
  onClose,
  onDisabled,
}: {
  onClose: () => void;
  onDisabled: () => Promise<void>;
}) {
  const { t } = useTranslation('lock');
  const [error, setError] = useState<unknown>(null);
  const form = useForm<DisableFormValues>({
    resolver: zodResolver(ScreenLockDisableBody),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    shouldFocusError: false,
    defaultValues: { currentPassword: '' },
  });
  const { formRef, focusFirstError } = useFormErrorFocus();
  const { errors, isSubmitting } = form.formState;

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      await screenLockDisable(values);
      await onDisabled();
    } catch (caught) {
      if (!applyServerFieldErrors(t, caught, form.setError, ['currentPassword'])) setError(caught);
      focusFirstError();
    }
  }, focusFirstError);

  return (
    <form ref={formRef} onSubmit={(event) => void submit(event)} noValidate className="space-y-4">
      {error !== null && <ProblemAlert error={error} />}
      <Field
        label={t('pinDialog.currentPassword')}
        required
        help={t('pinDialog.currentPasswordHelp')}
        error={errors.currentPassword?.message}
      >
        {(control) => (
          <PasswordInput
            {...control}
            {...form.register('currentPassword')}
            autoComplete="current-password"
            autoFocus
          />
        )}
      </Field>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose}>
          {t('ui:actions.cancel')}
        </Button>
        <SubmitButton
          variant="destructive"
          pending={isSubmitting}
          pendingLabel={t('ui:actions.saving')}
          icon={<LockKeyholeOpenIcon aria-hidden />}
        >
          {t('disableDialog.submit')}
        </SubmitButton>
      </DialogFooter>
    </form>
  );
}
