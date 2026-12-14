import { APP_LANGUAGES } from '@droppex/i18n';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { APP_NAME, changeLanguage } from '../i18n';

/** Choix de la langue de l'application Livreur : français ou anglais (décision n° 45). */
export function LanguageSwitcher() {
  const { t, i18n } = useTranslation();
  return (
    <View className="flex-row items-center justify-center gap-2" accessibilityLabel={t('language')}>
      {APP_LANGUAGES[APP_NAME].map((language) => {
        const selected = i18n.language === language;
        return (
          <Button
            key={language}
            size="sm"
            variant={selected ? 'default' : 'outline'}
            accessibilityState={{ selected }}
            onPress={() => void changeLanguage(language)}
          >
            <Text>{t(`languages.${language}`)}</Text>
          </Button>
        );
      })}
    </View>
  );
}
