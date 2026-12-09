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
import { Trans, useTranslation } from 'react-i18next';
import { type ApiHealth, fetchApiHealth } from './api-health';
import { API_URL } from './config';

/**
 * Contrôle de la communication avec l'API (`GET /health`), au chargement et à la demande.
 * Provisoire, pour la page de contrôle du squelette ; textes traduits (espace de noms `health`).
 */
export function ApiStatus() {
  const { t } = useTranslation(['health', 'common']);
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
        <CardTitle>{t('title')}</CardTitle>
        <CardDescription className="break-all">
          <bdi dir="ltr">{API_URL}/health</bdi>
        </CardDescription>
        <CardAction>
          <Button variant="outline" size="sm" onClick={check} disabled={checking}>
            <RefreshCwIcon className={checking ? 'animate-spin' : undefined} aria-hidden />
            {t('common:check')}
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent aria-live="polite" className="space-y-3">
        {health === null ? (
          <Skeleton className="h-6 w-48" />
        ) : !health.reachable ? (
          <div className="space-y-1">
            <Badge variant="destructive">{t('unreachable')}</Badge>
            <p className="text-sm text-muted-foreground">
              <Trans t={t} i18nKey="webHint" components={[<code />, <code />, <code />]} />
            </p>
          </div>
        ) : (
          <>
            <Badge variant={health.report.status === 'ok' ? 'default' : 'destructive'}>
              {health.report.status === 'ok' ? t('allUp') : t('someDown')}
            </Badge>
            <ul className="flex flex-wrap gap-2">
              {Object.entries(health.report.dependencies).map(([name, state]) => (
                <li key={name}>
                  <Badge variant={state === 'up' ? 'secondary' : 'destructive'}>
                    {t('dependencyState', {
                      name: t(`dependencies.${name}`, { defaultValue: name }),
                      state: state === 'up' ? t('up') : t('down'),
                    })}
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
