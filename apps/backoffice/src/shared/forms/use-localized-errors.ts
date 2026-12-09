import { useEffect } from 'react';
import type { FieldValues, Path, UseFormReturn } from 'react-hook-form';
import { i18n } from '../i18n';

/**
 * Les messages Zod sont traduits au moment de la validation (`installZodMessages`) : au changement
 * de langue, revalide les seuls champs déjà en erreur pour que leurs messages suivent la langue.
 */
export function useLocalizedErrors<T extends FieldValues>(form: UseFormReturn<T>): void {
  useEffect(() => {
    const retranslate = () => {
      const invalid = Object.keys(form.formState.errors) as Path<T>[];
      if (invalid.length) void form.trigger(invalid);
    };
    i18n.on('languageChanged', retranslate);
    return () => i18n.off('languageChanged', retranslate);
  }, [form]);
}
