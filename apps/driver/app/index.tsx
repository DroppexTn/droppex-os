import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Skeleton } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { RefreshCwIcon } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { type ApiHealth, fetchApiHealth } from '../src/api-health';
import { LanguageSwitcher } from '../src/components/language-switcher';
import { API_URL } from '../src/config';
import { APP_NAME } from '../src/i18n';

/** Accueil provisoire du squelette : contrôle de la communication avec l'API (`GET /health`). */
export default function HomeScreen() {
  const { t } = useTranslation(['health', 'common']);
  const [health, setHealth] = useState<ApiHealth | null>(null);
  const [checking, setChecking] = useState(true);
  const lastCheck = useRef(0);

  // Lance la vérification ; l'état ne change qu'à la réponse (`checking` vaut déjà true au montage).
  const start = useCallback(() => {
    const id = ++lastCheck.current;
    void fetchApiHealth().then((result) => {
      // Seule la vérification la plus récente s'affiche
      if (id !== lastCheck.current) return;
      setHealth(result);
      setChecking(false);
    });
  }, []);

  const check = () => {
    setChecking(true);
    start();
  };

  useEffect(() => {
    start();
    const checks = lastCheck;
    return () => {
      checks.current++; // ignore la réponse en cours si l'écran est retiré
    };
  }, [start]);

  return (
    <View className="flex-1 justify-center gap-6 bg-background p-6">
      <Text variant="h3" className="text-center">
        {t(`common:appName.${APP_NAME}`)}
      </Text>
      <LanguageSwitcher />

      <Card>
        <CardHeader>
          <CardTitle>{t('title')}</CardTitle>
          <CardDescription className="font-mono">{API_URL}/health</CardDescription>
        </CardHeader>

        <CardContent className="gap-3" accessibilityLiveRegion="polite">
          {health === null ? (
            <>
              <Skeleton className="h-6 w-56" />
              <Skeleton className="h-6 w-40" />
            </>
          ) : !health.reachable ? (
            <>
              <Badge variant="destructive" className="self-start">
                <Text>{t('unreachable')}</Text>
              </Badge>
              <Text variant="muted">{t('driverHint')}</Text>
            </>
          ) : (
            <>
              <Badge
                variant={health.report.status === 'ok' ? 'default' : 'destructive'}
                className="self-start"
              >
                <Text>{health.report.status === 'ok' ? t('allUp') : t('someDown')}</Text>
              </Badge>
              <View className="flex-row flex-wrap gap-2">
                {Object.entries(health.report.dependencies).map(([name, state]) => (
                  <Badge key={name} variant={state === 'up' ? 'secondary' : 'destructive'}>
                    <Text>
                      {t('dependencyState', {
                        name: t(`dependencies.${name}`, { defaultValue: name }),
                        state: state === 'up' ? t('up') : t('down'),
                      })}
                    </Text>
                  </Badge>
                ))}
              </View>
            </>
          )}

          <Button
            variant="outline"
            className="mt-2"
            disabled={checking}
            accessibilityState={{ disabled: checking, busy: checking }}
            onPress={check}
          >
            <Icon as={RefreshCwIcon} className="size-5" />
            <Text>{checking ? t('common:checking') : t('common:check')}</Text>
          </Button>
        </CardContent>
      </Card>
    </View>
  );
}
