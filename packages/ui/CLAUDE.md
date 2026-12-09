# packages/ui — CLAUDE.md

Bibliothèque de composants partagée par `apps/portal` et `apps/backoffice` (DAT §13, §17) : shadcn/ui (primitives **Radix UI**, style `new-york`) + Tailwind CSS v4. Voir aussi le `CLAUDE.md` racine et le [guide UI/UX](../../docs/ui-ux/README.md) (§4, §6, §10).

## Aujourd'hui

- Paquet interne **sans étape de build** : `exports` pointe vers les sources, compilées par Vite et vérifiées par `tsc -b` de chaque application.
- `src/styles/globals.css` : seule source du thème (Tailwind, `tw-animate-css`, variables shadcn, variante `dark` par la classe `.dark`). Les directives `@source` y listent les dossiers analysés (`apps/portal/src`, `apps/backoffice/src`, `src/components`) : en ajouter une pour tout nouveau site.
- **Thème Droppex** (guide UI/UX §3–§4, `docs/open-questions.md` n° 6 à 9) : échelle `brand-50..900` (`brand-500` = `#EF6824`, orange du logo, jamais pour du texte sur blanc) ; `primary` = `brand-700` `#C2410C` en clair (texte blanc), `#EF6824` avec texte sombre en mode sombre ; couleurs `success`, `warning`, `info` en plus de celles de shadcn ; polices Inter et JetBrains Mono auto-hébergées (`@fontsource-variable/*`, importées dans `globals.css`), chiffres tabulaires. Rayons du guide §3.5 : `rounded-lg` 8 px, `rounded-xl` 12 px, `rounded-2xl` 16 px.
- **Visibilité (WCAG)** : contour des champs, des boutons `outline` et piste de l'interrupteur = jeton `--input` à 3:1 minimum ; focus des boutons, onglets et interrupteur = anneau plein `ring-2 ring-ring ring-offset-2` (jamais `ring-ring/50`) ; survols en `bg-muted` (jamais `bg-accent`, orange trop pâle) ; bouton principal `hover:bg-primary-hover` / `active:bg-primary-active` (fonce en clair, s'éclaircit en sombre) ; squelette gris `bg-muted-foreground/20`. Tailles des boutons du guide §6.1 : `sm` 32 px, défaut 40 px, `lg` 48 px ; champs et listes 40 px.
- `src/components/` : button, input, label, card, badge, dialog, dropdown-menu, select, switch, tabs, tooltip, skeleton, separator, sonner.
- **Langues** (décision n° 45) : le portail est aussi en arabe, de droite à gauche. Seulement des propriétés logiques (`ms-`/`me-`, `ps-`/`pe-`, `start-`/`end-`, `text-start`/`text-end`, `border-s`/`border-e`), jamais `left`/`right` ni `ml-`/`pr-` ; icônes directionnelles `rtl:rotate-180`. Les animations `data-[side=left|right]` de Radix restent physiques (le côté est déjà résolu). Police arabe Noto Sans Arabic en repli de `--font-sans` (chargée seulement pour les caractères arabes). **Aucun texte** dans ui : les libellés arrivent en propriétés traduites (`DialogContent closeLabel`, `DialogFooter closeLabel`).
- `src/lib/utils.ts` : `cn()`, réexporté du paquet `cn` (shadcn-ui/cn). Les composants générés importent `cn` directement ; le code des applications importe `@droppex/ui/lib/utils`.

## Utilisation dans une application

```ts
import '@droppex/ui/globals.css'                       // une fois, dans main.tsx
import { Button } from '@droppex/ui/components/button'
import { cn } from '@droppex/ui/lib/utils'
```

`main.tsx` monte déjà `<TooltipProvider>` et `<Toaster />` ; afficher un toast avec `toast()` de `sonner`.

## Ajouter un composant shadcn

Depuis ce dossier : `pnpm dlx shadcn@latest add <composant>` (fichier créé dans `src/components/`).
- Lancée depuis une application, la CLI ajoute aussi des dépendances au `package.json` de l'application : les retirer, elles appartiennent à ce paquet.
- Si `pnpm install` refuse un paquet trop récent (politique `minimumReleaseAge`), prendre une version plus ancienne qui passe ; **ne pas** accepter l'ajout de `minimumReleaseAgeExclude` dans `pnpm-workspace.yaml`.
- Un composant qui importe `next-themes` (ex. `sonner`) est adapté : le thème passe par une prop.

## Règles

- **Jamais de couleur en dur** (`bg-[#…]`) : uniquement les variables du thème (`bg-primary`, `text-muted-foreground`…). Changer la charte = modifier `globals.css` seulement.
- Variantes avec `cva` + `cn()` ; un seul `Button`, un seul `Badge`, un seul `Dialog` (guide §4).
- Icônes `lucide-react` ; `aria-hidden` si un texte accompagne l'icône, `aria-label` sur un bouton icône seule (guide §10).
- Aucun texte métier ni appel d'API ici : composants de présentation seulement. Le champ de scan et le lecteur de sons (DAT §17) viendront ici quand ils seront spécifiés.
