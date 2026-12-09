import { APP_LANGUAGES, type Language } from '@droppex/i18n';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@droppex/ui/components/select';
import { LanguagesIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { APP_NAME, changeLanguage } from './i18n';

/** Choix de la langue : seulement celles de l'application (décision n° 45). */
export function LanguageSwitcher() {
  const { t, i18n } = useTranslation();
  return (
    <div className="flex items-center gap-2">
      <LanguagesIcon className="size-4" aria-hidden />
      <Select
        value={i18n.language}
        onValueChange={(value) => void changeLanguage(value as Language)}
      >
        <SelectTrigger size="sm" aria-label={t('language')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {APP_LANGUAGES[APP_NAME].map((language) => (
            <SelectItem key={language} value={language} lang={language}>
              {t(`languages.${language}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
