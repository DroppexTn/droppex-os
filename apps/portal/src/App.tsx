import { Badge } from '@droppex/ui/components/badge';
import { Button } from '@droppex/ui/components/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@droppex/ui/components/card';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@droppex/ui/components/dialog';
import { DroppexLogo } from '@droppex/ui/components/droppex-logo';
import { Input } from '@droppex/ui/components/input';
import { Label } from '@droppex/ui/components/label';
import { Separator } from '@droppex/ui/components/separator';
import { Skeleton } from '@droppex/ui/components/skeleton';
import { Switch } from '@droppex/ui/components/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@droppex/ui/components/tabs';
import { Tooltip, TooltipContent, TooltipTrigger } from '@droppex/ui/components/tooltip';
import { MoonIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ApiStatus } from './shared/api-status';
import { APP_NAME } from './shared/i18n';
import { LanguageSwitcher } from './shared/language-switcher';

/**
 * Page de contrôle provisoire de la bibliothèque UI (@droppex/ui), sans donnée métier.
 * À remplacer par les vrais écrans (DAT §13). Textes traduits (décision n° 45) : aucun texte en dur.
 */
export default function App() {
  const { t } = useTranslation(['common', 'demo']);
  const [dark, setDark] = useState(false);

  const toggleDark = (value: boolean) => {
    setDark(value);
    document.documentElement.classList.toggle('dark', value);
  };

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-4 md:p-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-3">
          <DroppexLogo className="h-6 sm:h-7" />
          <h1 className="text-2xl font-bold">{t(`appName.${APP_NAME}`)}</h1>
          <p className="text-sm text-muted-foreground">{t('demo:subtitle')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <LanguageSwitcher />
          <div className="flex items-center gap-2">
            <MoonIcon className="size-4" aria-hidden />
            <Label htmlFor="dark-mode">{t('darkMode')}</Label>
            <Switch id="dark-mode" checked={dark} onCheckedChange={toggleDark} />
          </div>
        </div>
      </header>

      <ApiStatus />

      <Separator />

      <Tabs defaultValue="form">
        <TabsList>
          <TabsTrigger value="form">{t('demo:tabs.form')}</TabsTrigger>
          <TabsTrigger value="loading">{t('demo:tabs.loading')}</TabsTrigger>
        </TabsList>

        <TabsContent value="form">
          <Card>
            <CardHeader>
              <CardTitle>{t('demo:card.title')}</CardTitle>
              <CardDescription>{t('demo:card.description')}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="demo-input">{t('demo:field.label')}</Label>
                <Input id="demo-input" placeholder={t('demo:field.placeholder')} />
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge>{t('demo:buttons.default')}</Badge>
                <Badge variant="secondary">{t('demo:buttons.secondary')}</Badge>
                <Badge variant="outline">{t('demo:buttons.outline')}</Badge>
                <Badge variant="destructive">{t('demo:buttons.destructive')}</Badge>
              </div>
            </CardContent>
            <CardFooter className="flex flex-wrap gap-2">
              <Button onClick={() => toast.success(t('demo:toast.shown'))}>
                {t('demo:toast.show')}
              </Button>
              <Dialog>
                <DialogTrigger asChild>
                  <Button variant="outline">{t('demo:dialog.open')}</Button>
                </DialogTrigger>
                <DialogContent closeLabel={t('close')}>
                  <DialogHeader>
                    <DialogTitle>{t('demo:dialog.title')}</DialogTitle>
                    <DialogDescription>{t('demo:dialog.description')}</DialogDescription>
                  </DialogHeader>
                  <DialogFooter>
                    <DialogClose asChild>
                      <Button variant="secondary">{t('close')}</Button>
                    </DialogClose>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost">{t('demo:tooltip.trigger')}</Button>
                </TooltipTrigger>
                <TooltipContent>{t('demo:tooltip.content')}</TooltipContent>
              </Tooltip>
            </CardFooter>
          </Card>
        </TabsContent>

        <TabsContent value="loading">
          <Card>
            <CardContent className="space-y-3">
              <Skeleton className="h-6 w-1/3" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-2/3" />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </main>
  );
}
