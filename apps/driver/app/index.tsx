import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Skeleton } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { RefreshCwIcon } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { type ApiHealth, fetchApiHealth } from '../src/api-health';
import { API_URL } from '../src/config';

const DEPENDENCY_LABELS: Record<string, string> = {
  database: 'PostgreSQL',
  redis: 'Redis',
  storage: 'Stockage S3',
};

/** Accueil provisoire du squelette : contrôle de la communication avec l'API (`GET /health`). */
export default function HomeScreen() {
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
        Droppex Livreur
      </Text>

      <Card>
        <CardHeader>
          <CardTitle>Communication avec l'API</CardTitle>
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
                <Text>API injoignable</Text>
              </Badge>
              <Text variant="muted">
                Vérifier que l'API tourne (pnpm dev), que le téléphone est sur le même réseau que le
                PC, le pare-feu Windows (port 3000) et EXPO_PUBLIC_API_URL.
              </Text>
            </>
          ) : (
            <>
              <Badge
                variant={health.report.status === 'ok' ? 'default' : 'destructive'}
                className="self-start"
              >
                <Text>
                  {health.report.status === 'ok'
                    ? 'API joignable, tous les services répondent'
                    : 'API joignable, service en panne'}
                </Text>
              </Badge>
              <View className="flex-row flex-wrap gap-2">
                {Object.entries(health.report.dependencies).map(([name, state]) => (
                  <Badge key={name} variant={state === 'up' ? 'secondary' : 'destructive'}>
                    <Text>
                      {DEPENDENCY_LABELS[name] ?? name} : {state === 'up' ? 'OK' : 'en panne'}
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
            <Text>{checking ? 'Vérification…' : 'Vérifier'}</Text>
          </Button>
        </CardContent>
      </Card>
    </View>
  );
}
