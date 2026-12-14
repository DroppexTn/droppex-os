import { geoRenameGovernorate, type Governorate } from '@droppex/api-client';
import { GeoRenameGovernorateBody } from '@droppex/api-client/zod';
import { Button } from '@droppex/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@droppex/ui/components/dialog';
import { Input } from '@droppex/ui/components/input';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { SaveIcon } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { API_PATHS, invalidatePaths } from '@/shared/api/invalidate';
import { Field } from '@/shared/components/field';
import { ProblemAlert } from '@/shared/components/states';
import { SubmitButton } from '@/shared/components/submit-button';
import { applyServerFieldErrors } from '@/shared/errors';
import { useFormErrorFocus } from '@/shared/forms/focus-first-error';
import { trimmed } from '@/shared/forms/trimmed';

const RenameSchema = z.object({ name: trimmed(GeoRenameGovernorateBody.shape.name) });
type RenameInput = z.input<typeof RenameSchema>;
type RenameOutput = z.output<typeof RenameSchema>;

interface GovernorateDialogProps {
  governorate: Governorate | null;
  onClose: () => void;
}

/**
 * Renommage d'un gouvernorat (`PATCH /geo/governorates/{code}`, `geo.referential` Validation,
 * décision n° 64) : seul le nom change, jamais le code.
 */
export function GovernorateDialog({ governorate, onClose }: GovernorateDialogProps) {
  const { t } = useTranslation('geo');
  return (
    <Dialog open={governorate !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        {governorate && (
          <>
            <DialogHeader>
              <DialogTitle>{t('governorates.rename.title')}</DialogTitle>
              <DialogDescription>{t('governorates.rename.description')}</DialogDescription>
            </DialogHeader>
            <RenameForm
              key={`${governorate.id}-${governorate.version}`}
              governorate={governorate}
              onClose={onClose}
            />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function RenameForm({ governorate, onClose }: { governorate: Governorate; onClose: () => void }) {
  const { t } = useTranslation('geo');
  const queryClient = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const form = useForm<RenameInput, unknown, RenameOutput>({
    resolver: zodResolver(RenameSchema),
    shouldFocusError: false,
    defaultValues: { name: governorate.name },
  });
  const { formRef, focusFirstError } = useFormErrorFocus();
  const { errors } = form.formState;

  const submit = form.handleSubmit(async ({ name }) => {
    setError(null);
    if (name === governorate.name) {
      onClose();
      return;
    }
    try {
      await geoRenameGovernorate(governorate.code, { version: governorate.version, name });
      await invalidatePaths(queryClient, API_PATHS.delegations);
      toast.success(t('governorates.rename.saved', { name }));
      onClose();
    } catch (caught) {
      if (!applyServerFieldErrors(t, caught, form.setError, ['name'])) setError(caught);
      focusFirstError();
    }
  }, focusFirstError);

  return (
    <form ref={formRef} onSubmit={(event) => void submit(event)} noValidate className="space-y-4">
      {error !== null && (
        <ProblemAlert
          error={error}
          onReload={() => {
            void invalidatePaths(queryClient, API_PATHS.delegations);
            onClose();
          }}
        />
      )}
      <Field
        label={t('governorates.rename.name')}
        required
        help={t('governorates.rename.codeFixed', { code: governorate.code })}
        error={errors.name?.message}
      >
        {(control) => <Input {...control} {...form.register('name')} maxLength={120} autoFocus />}
      </Field>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose}>
          {t('ui:actions.cancel')}
        </Button>
        <SubmitButton
          pending={form.formState.isSubmitting}
          pendingLabel={t('ui:actions.saving')}
          icon={<SaveIcon aria-hidden />}
        >
          {t('ui:actions.save')}
        </SubmitButton>
      </DialogFooter>
    </form>
  );
}
