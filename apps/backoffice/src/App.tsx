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
import { Input } from '@droppex/ui/components/input';
import { Label } from '@droppex/ui/components/label';
import { Separator } from '@droppex/ui/components/separator';
import { Skeleton } from '@droppex/ui/components/skeleton';
import { Switch } from '@droppex/ui/components/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@droppex/ui/components/tabs';
import { Tooltip, TooltipContent, TooltipTrigger } from '@droppex/ui/components/tooltip';
import { MoonIcon } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { ApiStatus } from './shared/api-status';

/**
 * Page de contrôle provisoire de la bibliothèque UI (@droppex/ui), sans donnée métier.
 * À remplacer par les vrais écrans (DAT §13). Textes provisoires en dur : i18next n'est pas encore installé.
 */
export default function App() {
  const [dark, setDark] = useState(false);

  const toggleDark = (value: boolean) => {
    setDark(value);
    document.documentElement.classList.toggle('dark', value);
  };

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-4 md:p-8">
      <header className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Droppex — Back-office</h1>
          <p className="text-sm text-muted-foreground">Contrôle des composants UI partagés</p>
        </div>
        <div className="flex items-center gap-2">
          <MoonIcon className="size-4" aria-hidden />
          <Label htmlFor="dark-mode">Mode sombre</Label>
          <Switch id="dark-mode" checked={dark} onCheckedChange={toggleDark} />
        </div>
      </header>

      <ApiStatus />

      <Separator />

      <Tabs defaultValue="form">
        <TabsList>
          <TabsTrigger value="form">Formulaire</TabsTrigger>
          <TabsTrigger value="loading">Chargement</TabsTrigger>
        </TabsList>

        <TabsContent value="form">
          <Card>
            <CardHeader>
              <CardTitle>Exemple de carte</CardTitle>
              <CardDescription>Boutons, champ, pastilles, modale et toast.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="demo-input">Champ de saisie</Label>
                <Input id="demo-input" placeholder="Texte libre" />
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge>Par défaut</Badge>
                <Badge variant="secondary">Secondaire</Badge>
                <Badge variant="outline">Contour</Badge>
                <Badge variant="destructive">Danger</Badge>
              </div>
            </CardContent>
            <CardFooter className="flex flex-wrap gap-2">
              <Button onClick={() => toast.success('Toast affiché')}>Afficher un toast</Button>
              <Dialog>
                <DialogTrigger asChild>
                  <Button variant="outline">Ouvrir une modale</Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Modale de démonstration</DialogTitle>
                    <DialogDescription>
                      Fermeture par Échap, clic extérieur ou bouton.
                    </DialogDescription>
                  </DialogHeader>
                  <DialogFooter>
                    <DialogClose asChild>
                      <Button variant="secondary">Fermer</Button>
                    </DialogClose>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost">Survoler</Button>
                </TooltipTrigger>
                <TooltipContent>Info-bulle</TooltipContent>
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
