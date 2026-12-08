import { Badge } from '@droppex/ui/components/badge';
import { Button } from '@droppex/ui/components/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@droppex/ui/components/card';
import { Skeleton } from '@droppex/ui/components/skeleton';
import { RefreshCwIcon } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { type ApiHealth, fetchApiHealth } from './api-health';
import { API_URL } from './config';

const DEPENDENCY_LABELS: Record<string, string> = {
  database: 'PostgreSQL',
  redis: 'Redis',
  storage: 'Stockage S3',
};

/**
 * Contrôle de la communication avec l'API (`GET /health`), au chargement et à la demande.
 * Provisoire, pour la page de contrôle du squelette ; textes en dur tant qu'i18next n'est pas installé.
 */
export function ApiStatus() {
  const [health, setHealth] = useState<ApiHealth | null>(null);
  const [checking, setChecking] = useState(true);
  const current = useRef<AbortController | null>(null);

  // Lance la vérification ; l'état ne change qu'à la réponse (`checking` vaut déjà true au montage).
  const start = useCallback(() => {
    current.current?.abort();
    const controller = new AbortController();
    current.current = controller;
    fetchApiHealth(controller.signal).then(
      (result) => {
        setHealth(result);
        setChecking(false);
      },
      () => undefined, // vérification remplacée par une plus récente, ou composant retiré
    );
  }, []);

  const check = () => {
    setChecking(true);
    start();
  };

  useEffect(() => {
    start();
    return () => current.current?.abort();
  }, [start]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Communication avec l'API</CardTitle>
        <CardDescription className="break-all">{API_URL}/health</CardDescription>
        <CardAction>
          <Button variant="outline" size="sm" onClick={check} disabled={checking}>
            <RefreshCwIcon className={checking ? 'animate-spin' : undefined} aria-hidden />
            Vérifier
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent aria-live="polite" className="space-y-3">
        {health === null ? (
          <Skeleton className="h-6 w-48" />
        ) : !health.reachable ? (
          <div className="space-y-1">
            <Badge variant="destructive">API injoignable</Badge>
            <p className="text-sm text-muted-foreground">
              Vérifier que l'API tourne (<code>pnpm dev</code>), l'adresse <code>VITE_API_URL</code>{' '}
              et que ce site est dans <code>WEB_ORIGINS</code>.
            </p>
          </div>
        ) : (
          <>
            <Badge variant={health.report.status === 'ok' ? 'default' : 'destructive'}>
              {health.report.status === 'ok'
                ? 'API joignable, tous les services répondent'
                : 'API joignable, service en panne'}
            </Badge>
            <ul className="flex flex-wrap gap-2">
              {Object.entries(health.report.dependencies).map(([name, state]) => (
                <li key={name}>
                  <Badge variant={state === 'up' ? 'secondary' : 'destructive'}>
                    {DEPENDENCY_LABELS[name] ?? name} : {state === 'up' ? 'OK' : 'en panne'}
                  </Badge>
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  );
}
