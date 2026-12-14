import { branchesCreate, branchesUpdate, type Branch, type BranchKind } from '@droppex/api-client';
import { BranchesCreateBody, BranchesUpdateBody } from '@droppex/api-client/zod';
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
import { RadioGroup, RadioGroupItem } from '@droppex/ui/components/radio-group';
import { Textarea } from '@droppex/ui/components/textarea';
import { cn } from '@droppex/ui/lib/utils';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { Building2Icon, SaveIcon, WarehouseIcon } from 'lucide-react';
import { useId, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { API_PATHS, invalidatePaths } from '@/shared/api/invalidate';
import { Field, FieldSet } from '@/shared/components/field';
import { ProblemAlert } from '@/shared/components/states';
import { SubmitButton } from '@/shared/components/submit-button';
import { applyServerFieldErrors, problemCode, problemMessage } from '@/shared/errors';
import { useFormErrorFocus } from '@/shared/forms/focus-first-error';
import { trimmed } from '@/shared/forms/trimmed';
import { coordinateInput, coordinateText, upperCode } from './geo-forms';

const KINDS = [
  { value: 'HUB', icon: WarehouseIcon },
  { value: 'AGENCY', icon: Building2Icon },
] as const satisfies readonly { value: BranchKind; icon: unknown }[];

const BranchSchema = z.object({
  code: z.string(),
  name: trimmed(BranchesCreateBody.shape.name),
  kind: BranchesCreateBody.shape.kind,
  address: z.string().trim().max(250),
  lat: coordinateInput(BranchesUpdateBody.shape.lat),
  lng: coordinateInput(BranchesUpdateBody.shape.lng),
});
// Le code n'est saisi qu'à la création, puis n'est plus modifiable
const CreateSchema = BranchSchema.extend({ code: BranchesCreateBody.shape.code });
type BranchInput = z.input<typeof BranchSchema>;
type BranchOutput = z.output<typeof BranchSchema>;
const FIELDS = ['code', 'name', 'kind', 'address', 'lat', 'lng'] as const;

interface BranchDialogProps {
  open: boolean;
  /** Absent : création */
  branch?: Branch;
  onClose: () => void;
  onCreated?: (branch: Branch) => void;
}

/** Création ou modification d'un hub ou d'une agence (`geo.referential` Validation). */
export function BranchDialog({ open, branch, onClose, onCreated }: BranchDialogProps) {
  const { t } = useTranslation('geo');
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {branch ? t('branches.edit.title', { name: branch.name }) : t('branches.create')}
          </DialogTitle>
          <DialogDescription>
            {t(branch ? 'branches.edit.description' : 'branches.createDescription')}
          </DialogDescription>
        </DialogHeader>
        {open && (
          <BranchForm
            key={branch ? `${branch.id}-${branch.version}` : 'new'}
            branch={branch}
            onClose={onClose}
            onCreated={onCreated}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function BranchForm({ branch, onClose, onCreated }: Omit<BranchDialogProps, 'open'>) {
  const { t } = useTranslation('geo');
  const queryClient = useQueryClient();
  const kindId = useId();
  const [error, setError] = useState<unknown>(null);
  const form = useForm<BranchInput, unknown, BranchOutput>({
    resolver: zodResolver(branch ? BranchSchema : CreateSchema),
    shouldFocusError: false,
    defaultValues: {
      code: branch?.code ?? '',
      name: branch?.name ?? '',
      kind: branch?.kind ?? 'AGENCY',
      address: branch?.address ?? '',
      lat: coordinateText(branch?.lat),
      lng: coordinateText(branch?.lng),
    },
  });
  const { formRef, focusFirstError } = useFormErrorFocus();
  const { errors } = form.formState;

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      if (!branch) {
        const created = await branchesCreate({
          code: values.code,
          name: values.name.trim(),
          kind: values.kind,
          ...(values.address && { address: values.address }),
          ...(values.lat !== null && { lat: values.lat }),
          ...(values.lng !== null && { lng: values.lng }),
        });
        await invalidatePaths(queryClient, API_PATHS.branches);
        toast.success(t('branches.created', { name: created.name }));
        onCreated?.(created);
        onClose();
        return;
      }
      const address = values.address || null;
      const body = {
        version: branch.version,
        ...(values.name.trim() !== branch.name && { name: values.name.trim() }),
        ...(values.kind !== branch.kind && { kind: values.kind }),
        ...(address !== branch.address && { address }),
        ...(values.lat !== branch.lat && { lat: values.lat }),
        ...(values.lng !== branch.lng && { lng: values.lng }),
      };
      if (Object.keys(body).length > 1) {
        await branchesUpdate(branch.id, body);
        await invalidatePaths(queryClient, API_PATHS.branches);
        toast.success(t('branches.saved', { name: values.name.trim() }));
      }
      onClose();
    } catch (caught) {
      if (problemCode(caught) === 'BRANCH_CODE_TAKEN') {
        form.setError('code', { type: 'server', message: problemMessage(t, caught) });
      } else if (!applyServerFieldErrors(t, caught, form.setError, FIELDS)) {
        setError(caught);
      }
      focusFirstError();
    }
  }, focusFirstError);

  return (
    <form ref={formRef} onSubmit={(event) => void submit(event)} noValidate className="space-y-4">
      {error !== null && (
        <ProblemAlert
          error={error}
          onReload={() => {
            void invalidatePaths(queryClient, API_PATHS.branches);
            onClose();
          }}
        />
      )}
      <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
        <Field
          label={t('branches.columns.code')}
          required={!branch}
          help={branch ? t('branches.form.codeFixed') : t('branches.form.codeHelp')}
          error={errors.code?.message}
        >
          {(control) => (
            <Controller
              control={form.control}
              name="code"
              render={({ field }) => (
                <Input
                  {...control}
                  {...field}
                  onChange={(event) => field.onChange(upperCode(event.target.value))}
                  className="font-mono uppercase"
                  dir="ltr"
                  maxLength={40}
                  readOnly={Boolean(branch)}
                  autoFocus={!branch}
                  placeholder="SOUSSE"
                />
              )}
            />
          )}
        </Field>
        <Field label={t('branches.columns.name')} required error={errors.name?.message}>
          {(control) => (
            <Input
              {...control}
              {...form.register('name')}
              maxLength={120}
              autoFocus={Boolean(branch)}
            />
          )}
        </Field>
      </div>
      <FieldSet legend={t('branches.columns.kind')} required>
        <Controller
          control={form.control}
          name="kind"
          render={({ field }) => (
            <RadioGroup
              value={field.value}
              onValueChange={field.onChange}
              className="grid gap-2 sm:grid-cols-2"
            >
              {KINDS.map(({ value, icon: Icon }) => (
                <label
                  key={value}
                  htmlFor={`${kindId}-${value}`}
                  className={cn(
                    'flex cursor-pointer items-center gap-3 rounded-xl border bg-card p-3 transition-colors duration-150 hover:bg-muted/50',
                    field.value === value && 'border-primary ring-2 ring-primary/20',
                  )}
                >
                  <RadioGroupItem id={`${kindId}-${value}`} value={value} />
                  <Icon className="size-4 text-muted-foreground" aria-hidden />
                  <span className="text-sm font-medium">{t(`branches.kind.${value}`)}</span>
                </label>
              ))}
            </RadioGroup>
          )}
        />
      </FieldSet>
      <Field label={t('branches.columns.address')} optional error={errors.address?.message}>
        {(control) => (
          <Textarea {...control} {...form.register('address')} rows={2} maxLength={250} />
        )}
      </Field>
      <fieldset className="space-y-2">
        <legend className="text-xs font-semibold">{t('coordinates.title')}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('coordinates.lat')} optional error={errors.lat?.message}>
            {(control) => (
              <Input
                {...control}
                {...form.register('lat')}
                inputMode="decimal"
                dir="ltr"
                placeholder="35.8256"
              />
            )}
          </Field>
          <Field label={t('coordinates.lng')} optional error={errors.lng?.message}>
            {(control) => (
              <Input
                {...control}
                {...form.register('lng')}
                inputMode="decimal"
                dir="ltr"
                placeholder="10.6084"
              />
            )}
          </Field>
        </div>
      </fieldset>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose}>
          {t('ui:actions.cancel')}
        </Button>
        <SubmitButton
          pending={form.formState.isSubmitting}
          pendingLabel={branch ? t('ui:actions.saving') : t('ui:actions.creating')}
          icon={<SaveIcon aria-hidden />}
        >
          {branch ? t('ui:actions.save') : t('branches.createAction')}
        </SubmitButton>
      </DialogFooter>
    </form>
  );
}
