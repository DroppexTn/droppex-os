# packages/ui — CLAUDE.md

Bibliothèque de composants partagée par `apps/portal` et `apps/backoffice` (DAT §13, §17) : shadcn/ui (primitives **Radix UI**, style `new-york`) + Tailwind CSS v4. Voir aussi le `CLAUDE.md` racine et le [guide UI/UX](../../docs/ui-ux/README.md) (§4, §6, §10).

## Aujourd'hui

- Paquet interne **sans étape de build** : `exports` pointe vers les sources, compilées par Vite et vérifiées par `tsc -b` de chaque application.
- `src/styles/globals.css` : seule source du thème (Tailwind, `tw-animate-css`, variables shadcn, variante `dark` par la classe `.dark`). Les directives `@source` y listent les dossiers analysés (`apps/portal/src`, `apps/backoffice/src`, `src/components`) : en ajouter une pour tout nouveau site.
- **Thème Droppex** (guide UI/UX §3–§4, `docs/open-questions.md` n° 6 à 9) : échelle `brand-50..900` (`brand-500` = `#EA580C`, orange officiel partout, décision n° 54) ; `primary` = `#EA580C` (texte blanc en clair comme en sombre), survol `brand-700` `#C2410C`, liens et petits textes en `brand-700` ; couleurs `success`, `warning`, `info` en plus de celles de shadcn ; polices Inter et JetBrains Mono auto-hébergées (`@fontsource-variable/*`, importées dans `globals.css`), chiffres tabulaires. Rayons du guide §3.5 : `rounded-lg` 8 px, `rounded-xl` 12 px, `rounded-2xl` 16 px.
- **Visibilité (WCAG)** : contour des champs, des boutons `outline` et piste de l'interrupteur = jeton `--input` à 3:1 minimum ; focus des boutons, onglets et interrupteur = anneau plein `ring-2 ring-ring ring-offset-2` (jamais `ring-ring/50`) ; survols en `bg-muted` (jamais `bg-accent`, orange trop pâle) ; bouton principal `hover:bg-primary-hover` / `active:bg-primary-active` (fonce dans les deux modes, le texte blanc reste lisible) ; squelette gris `bg-muted-foreground/20`. Tailles des boutons du guide §6.1 : `sm` 32 px, défaut 40 px, `lg` 48 px ; champs et listes 40 px. **Sous 768 px, 44 px d’office** (guide §10, cibles tactiles) : `Input`, `SelectTrigger`, boutons `default` et `sm`, onglets (`TabsTrigger`, la liste prend la hauteur de ses onglets), cellules du calendrier ; `Checkbox` et `Switch` gardent leur taille avec une zone tactile de 44 px (`after:`). Ne plus ajouter `max-md:h-11` à la main sur ces composants ; un bouton icône (`icon`, `icon-sm`) reçoit encore `max-md:size-11` là où il est utilisé. `InputOTP` : `pushPasswordManagerStrategy="none"` (le champ caché élargi faisait défiler la page à 375 px).
- **Animations de fermeture** (tiroir, fenêtres, menus, listes, infobulles) : toujours `data-[state=closed]:animate-out data-[state=closed]:fill-mode-forwards`. Sans `fill-mode-forwards`, l’élément revient à sa position ouverte à la fin de l’animation, le temps que React le retire : pendant un changement de page, le tiroir mobile semblait se rouvrir puis se refermer.
- `src/components/` : alert, alert-dialog (confirmations destructives), avatar, badge, breadcrumb, button, calendar (`react-day-picker`, listes du mois et de l’année ; textes par la propriété `locale`), card, checkbox, command + popover (liste à recherche, guide §6.2), dialog, dropdown-menu, input, input-otp (code à 6 chiffres), label, pagination (`Pagination` avec `aria-label` traduit, `PaginationLink` lien ou bouton par `asChild`, `PaginationEllipsis` avec `label` ; écrite à la main sur le modèle shadcn, la CLI voulant réécrire `button.tsx`), radio-group, scroll-area, select, separator, sheet (tiroir mobile), skeleton, sonner, spinner, switch, table (`containerClassName` : cadre du défilement), tabs, textarea, toggle, toggle-group (niveaux de droit, jours d’ouverture), tooltip.
- **Langues** (décision n° 45) : le portail est aussi en arabe, de droite à gauche. Seulement des propriétés logiques (`ms-`/`me-`, `ps-`/`pe-`, `start-`/`end-`, `text-start`/`text-end`, `border-s`/`border-e`), jamais `left`/`right` ni `ml-`/`pr-` ; icônes directionnelles `rtl:rotate-180`. Les animations `data-[side=left|right]` de Radix restent physiques (le côté est déjà résolu). Police arabe Noto Sans Arabic en repli de `--font-sans` (chargée seulement pour les caractères arabes). **Aucun texte** dans ui : les libellés arrivent en propriétés traduites (`DialogContent closeLabel`, `DialogFooter closeLabel`).
- **Logo officiel** (décision n° 6) : `assets/droppex-logo.svg`, fichier fourni (droppex.com), gardé tel quel ; `src/components/droppex-logo.tsx` en reprend les tracés : `DroppexLogo` (logo complet, régler la hauteur `h-5`…) et `DroppexMark` (l’icône « D » officielle : D blanc, tracé du D du logo complet, sur un disque `currentColor`, carré ; menu réduit, barre mobile, écran d’attente). Couleur `text-brand-500` par `currentColor` (question n° 53) ; pour l’estomper, `opacity-*` sur l’icône entière (le D reste blanc) ; `title={null}` quand un texte voisin nomme déjà la marque. `assets/droppex-mark.svg` = la même icône « D » en vectoriel. Icône d’onglet : celle du site officiel (D blanc sur rond orange), reprise telle quelle dans `apps/*/public/favicon.png` (160 px) et `apple-touch-icon.png` (500 px). Jamais d’autre dessin du logo dans les applications.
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
