import { z } from 'zod';
import { i18n } from '../i18n';

/**
 * Messages des schémas Zod en français ou en anglais (guide UI/UX §6.2 : jamais de texte dans le
 * schéma). Les schémas eux-mêmes viennent du client généré (`@droppex/api-client/zod`), avec les
 * mêmes contraintes que le serveur (règle d'or n° 8).
 */
export function installZodMessages(): void {
  z.config({
    customError: (issue) => {
      const t = i18n.t.bind(i18n);
      const input = (issue as { input?: unknown }).input;
      switch (issue.code) {
        case 'invalid_type':
          return input === undefined || input === null || input === ''
            ? t('ui:form.required')
            : t('ui:form.invalid');
        case 'too_small': {
          const minimum = Number(issue.minimum);
          if (issue.origin === 'string') {
            return input === ''
              ? t('ui:form.required')
              : t('ui:form.minLength', { count: minimum });
          }
          if (issue.origin === 'array') {
            return minimum <= 1
              ? t('ui:form.chooseOne')
              : t('ui:form.minItems', { count: minimum });
          }
          return t('ui:form.min', { value: minimum });
        }
        case 'too_big': {
          const maximum = Number(issue.maximum);
          if (issue.origin === 'string') return t('ui:form.maxLength', { count: maximum });
          if (issue.origin === 'array') return t('ui:form.maxItems', { count: maximum });
          return t('ui:form.max', { value: maximum });
        }
        case 'invalid_format':
          return issue.format === 'email' ? t('ui:form.email') : t('ui:form.format');
        case 'invalid_value':
          return t('ui:form.chooseOne');
        default:
          return t('ui:form.invalid');
      }
    },
  });
}
