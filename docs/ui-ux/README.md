# Guide UI/UX Droppex OS

Charte visuelle et ergonomique des applications Droppex OS : `apps/portal`, `apps/backoffice` et, pour les principes, `apps/driver`. Elle est tirée de l'analyse de deux maquettes de référence, puis corrigée pour respecter l'accessibilité, le cahier technique (DAT) et les cahiers fonctionnels (SFD).

> **Statut : référence visuelle, à valider.** Ce guide ne définit aucune règle métier. En cas d'écart, l'ordre est : **SFD (`docs/spec/`) > DAT (`docs/technical/`) > ce guide > les maquettes**. Les décisions sur la charte (orange, bouton principal, couleurs d'état, polices, fonctions hors SFD) sont consignées dans [open-questions.md](../open-questions.md) (n° 6 à 10) : les maquettes ne servent que d'inspiration.

## Sommaire

0. [Comment utiliser ce guide](#0-comment-utiliser-ce-guide)
1. [Sources analysées](#1-sources-analysées)
2. [Principes UX Droppex](#2-principes-ux-droppex)
3. [Design tokens](#3-design-tokens)
4. [Mise en œuvre (Tailwind v4 + shadcn/ui)](#4-mise-en-œuvre-tailwind-v4--shadcnui)
5. [Mise en page](#5-mise-en-page)
6. [Catalogue de composants](#6-catalogue-de-composants)
7. [Écrans de référence](#7-écrans-de-référence)
8. [Formats d'affichage](#8-formats-daffichage)
9. [Langues et écriture de droite à gauche](#9-langues-et-écriture-de-droite-à-gauche)
10. [Accessibilité](#10-accessibilité)
11. [Corrections apportées aux maquettes](#11-corrections-apportées-aux-maquettes)
12. [À ne pas reprendre](#12-à-ne-pas-reprendre)
13. [Liste de contrôle d'un écran](#13-liste-de-contrôle-dun-écran)

---

## 0. Comment utiliser ce guide

| Je fais… | Je lis |
| --- | --- |
| Un nouvel écran du portail ou du back-office | §2, §5, §6, la fiche de l'écran le plus proche en §7, puis §13 avant la revue |
| Un composant partagé (`packages/ui`, plus tard) | §3, §4, §6, §10 |
| Un affichage d'état de colis, de chèque ou de plainte | §3.3 (toujours code + libellé + icône) |
| Un montant, une date, un téléphone, une référence | §8 |
| L'application Livreur | §2, §5.5, §10 ; DAT §14 et DS-06 font foi |

Les captures des maquettes sont dans [screens/](screens/). Elles montrent **l'inspiration**, pas la cible : chaque fiche du §7 indique ce qu'on garde et ce qu'on corrige.

---

## 1. Sources analysées

| | Maquette A : « Droppex DOS 4.0 – Dropship Pro Sender » | Maquette B : « Droppex Wallet & Cartes Droppex Pay – Espace Marchand » |
| --- | --- | --- |
| Forme | Application Next.js 15, React 19, Tailwind v4, Zustand, React Hook Form + Zod, lucide-react (générée avec AI Studio) | Un seul `index.html`, Tailwind par CDN (v3), lucide par CDN, Inter + JetBrains Mono |
| Public | Marchand Pro Sender et son équipe | Marchand (trésorerie) |
| Écrans | Dashboard, création de colis (unitaire + import CSV), Flux Entrant (REX), Bank & Fast-Cash, Plaintes, Multi-sites, Paramètres ; 6 modales | Une page : 3 soldes, carte de paiement physique / virtuelle, sécurité de la carte, grand livre ; 2 modales ; toasts |
| Thèmes | Clair et sombre ; français, arabe (RTL), anglais | Clair seulement ; français |
| Orange | `#F27420` (logo en dégradé `#FF7D26 → #EA5D06`) | `#FF6B00` |
| SFD proches | DS-04 (Pro Sender), DS-03 (Lite) | DS-04 §8 « Trésorerie Pro », DS-03 §8.2 « Bank » |
| Dossiers cibles (DAT §13) | `dashboard`, `parcel-create`, `imports`, `inbound-returns`, `bank`, `complaints`, `shops`, `settings` | `bank` (seulement ce qui existe dans les SFD) |

Les deux maquettes sont **des démonstrations sur données fictives**, sans serveur. Elles inventent des fonctions absentes des SFD (voir §12).

---

## 2. Principes UX Droppex

1. **L'état d'abord.** Chaque colis, lot, Runsheet, chèque ou plainte affiche son état DS-01 (code et libellé) au même endroit sur tous les écrans. Un utilisateur doit savoir *où en est* l'objet en moins d'une seconde.
2. **L'argent lisible et exact.** Montants en millimes, affichés `1 420,000 DT`, en police à chasse fixe, alignés à droite dans les tableaux. Un montant négatif porte un signe « − » visible, pas seulement une couleur. Toute action qui déplace de l'argent passe par une confirmation qui récapitule le montant (règles d'or 2 et 3 du DAT).
3. **Haute cadence.** 10 000 colis par jour : les listes sont paginées, triées et filtrées par le serveur (TanStack Table, DAT §13), les filtres sont dans l'adresse de la page, la recherche globale est toujours accessible (DS-03 §2).
4. **Clavier et douchette aux postes du dépôt.** Champ de scan toujours actif, raccourcis F2 et F3, aucune action à la souris, réponse en moins de 0,2 s, sons distincts (DAT §13 « Postes du dépôt »).
5. **Hors réseau côté livreur.** L'écran répond tout de suite, même sans réseau, et montre l'état de synchronisation (DAT §14).
6. **Les droits cachent, le serveur décide.** Ce qui n'est pas permis est masqué ou verrouillé avec une explication (ex. fonction Pro chez un Lite : visible et verrouillée, DAT §13). Le serveur reste seul juge.
7. **Jamais d'écran muet.** Chargement : squelettes gris. Liste vide : phrase claire et **action suivante proposée**. Erreur : message en français tiré du code d'erreur du serveur. Envoi : bouton désactivé avec indicateur, identifiant anti-doublon (DAT §13 « Comportements communs »).
8. **La couleur n'est jamais seule porteuse de sens.** Toujours une icône ou un texte en plus (daltonisme, écrans de dépôt en plein soleil).
9. **Aucune valeur métier en dur dans l'interface.** Frais, plafonds, seuils SLA et délais sont des paramètres (règle d'or 7). L'interface affiche ce que renvoie le serveur.

---

## 3. Design tokens

### 3.1 Couleurs de marque

Une seule échelle `brand`, reprise de la maquette A (ses tons 50 à 900 sont ceux de l'orange de Tailwind) :

| Token | Hex | Usage |
| --- | --- | --- |
| `brand-50` | `#FFF7ED` | Fond de sélection, fond d'encart d'information de marque |
| `brand-100` | `#FFEDD5` | Fond de badge de marque, avatar |
| `brand-200` | `#FED7AA` | Bordure d'encart de marque |
| `brand-300` | `#FDBA74` | Texte de marque sur fond sombre |
| `brand-400` | `#FB923C` | Texte et icônes de marque en mode sombre |
| **`brand-500`** | **`#EA580C`** *(officiel, Q. 6 et n° 54)* | Logo, **bouton principal** (texte blanc 3,56:1), élément actif, pastilles, illustrations |
| `brand-600` | `#EA580C` | = `brand-500` ; anneau de focus, icônes et texte d’accent en gras |
| **`brand-700`** | **`#C2410C`** | Survol du bouton principal, liens, références, petit texte de marque sur blanc (5,18:1) |
| `brand-800` | `#9A3412` | Bouton principal enfoncé, texte sur `brand-50/100` (6,38:1) |
| `brand-900` | `#7C2D12` | Texte très foncé sur fond de marque |

> **Bouton principal en orange officiel** (décision n° 54, remplace Q. 7) : texte blanc sur `#EA580C` = **3,56:1** en mode clair comme en sombre (suffisant pour le grand texte et les éléments d'interface, sous les 4,5:1 du texte courant : écart accepté) ; survol `brand-700` et appui `brand-800` dans les deux modes. Les liens et petits textes restent en `brand-700`.

### 3.2 Neutres et couleurs sémantiques

Neutres : échelle `slate` de Tailwind, commune aux deux maquettes.

| Rôle | Clair | Sombre |
| --- | --- | --- |
| Fond de page | `#F8FAFC` (slate-50) | `#0B0F17` |
| Surface (carte, modale) | `#FFFFFF` | `#151C2A` (plus clair que le fond : la maquette A mettait `#0F172A` sur `#0B0F17`, presque invisible) |
| Surface en retrait (champ, en-tête de tableau) | `#F1F5F9` (slate-100) | `#1E293B` (slate-800) |
| Bordure (carte, séparateur) | `#E2E8F0` (slate-200) | `#273449` (les ombres ne se voient pas en sombre) |
| Bordure de champ, bouton secondaire, piste d'interrupteur (`--input`) | `#8291A5` (3,21:1 sur carte) | `#5B6B82` (3,14:1 sur carte) : minimum 3:1 pour le contour d'un composant (WCAG 1.4.11) ; `slate-300` ne donnait que 1,48:1 |
| Texte principal | `#0F172A` (slate-900) | `#F1F5F9` (slate-100) |
| Texte secondaire | `#475569` (slate-600, 7,58:1) | `#CBD5E1` (slate-300) |
| Texte discret (minimum) | `#64748B` (slate-500, 4,76:1) | `#94A3B8` (slate-400, 6,96:1) |

`slate-400` (`#94A3B8`, 2,56:1 sur blanc) est **interdit pour du texte** en mode clair ; les deux maquettes l'emploient pour les indications et les unités.

| Sémantique | Texte sur blanc | Pastille (fond / texte / bordure) | Usage |
| --- | --- | --- | --- |
| Succès | `emerald-700` `#047857` (5,48:1) | `emerald-100` / `emerald-800` / `emerald-200` | Livré, encaissé, validé |
| Attention | `amber-700` `#B45309` (5,02:1) | `amber-100` / `amber-800` / `amber-200` | Tentative échouée, en attente, à vérifier |
| Danger | `rose-700` `#BE123C` (6,29:1) | `rose-100` / `rose-800` / `rose-200` | Erreur, perte, blocage, action destructive |
| Information | `blue-700` `#1D4ED8` (6,70:1) | `blue-100` / `blue-800` / `blue-200` | En cours, pris en charge |
| Neutre | `slate-600` | `slate-100` / `slate-700` / `slate-200` | Brouillon, annulé, sans état |
| Retour | `brand-700` | `brand-100` / `brand-800` / `brand-200` | Retour en préparation ou en transit |

Les nuances `-600` d'émeraude (3,77:1) et d'ambre (3,19:1) utilisées pour du texte dans la maquette A échouent sur blanc : prendre `-700`.

### 3.3 Couleurs d'état

Règle : une pastille d'état affiche **le code DS-01, le libellé et une icône**, par exemple `LIVR · Livré`. Les couleurs marquées « SFD » sont imposées par un cahier ; les autres sont un **choix de présentation** sans valeur métier, modifiable (Q. 8 : les SFD font foi).

**États du colis (DS-01 §1)**

| États | Famille | Icône lucide | Source |
| --- | --- | --- | --- |
| `EXCR` | Neutre | `file-pen` | Proposition |
| `END`, `RAM`, `EDEP`, `TRNS`, `RDEP`, `ENCR` | Information | `truck` (`ENCR` : `navigation`) | Proposition ; regroupés comme « En cours de livraison » par DS-03 §3.2 |
| `TNT1`, `TNT2`, `RET_DEP` | Attention | `alert-triangle` | Proposition ; « À vérifier » (DS-03 §3.2) |
| `LIVR` (`LIV_ESP`, `LIV_CHQ`), `ENCS`, `PAYE` | Succès | `check-circle-2` (`PAYE` : `banknote`) | Proposition ; regroupés comme « Colis livré » (DS-03 §3.2) |
| `PRTR`, `RTRN` | Retour (orange) | `undo-2` | **SFD** : DS-03 §6.1, « en orange » |
| `REX` | Succès | `package-check` | **SFD** : DS-03 §6.1, « en vert » |
| `ANNL` | Neutre, barré | `ban` | Proposition |
| `PERDU` | Danger | `search-x` | Proposition |

**Circuit des chèques (DS-01 §3)** : `CHQ_LIVREUR` attention, `CHQ_AGENCE` et `CHQ_TRANSIT` information, `CHQ_DISPO` succès, `CHQ_REMIS` neutre (terminé). *Proposition.*

**Autres couleurs imposées par les SFD**

| Élément | Couleurs | Source |
| --- | --- | --- |
| Plaintes | jaune « prise en charge », bleu « résolution en cours », vert « résolue » | DS-03 §8.1 |
| Trust Score du destinataire | vert fiable, orange mitigé ou nouveau, rouge risque élevé | DS-04 §4.1 |
| Courbe hebdomadaire | semaine en cours orange, semaine précédente noire | DS-03 §3.3 |
| Compteur SLA de la console Pick-up | orange puis rouge selon le temps d'attente (seuils = paramètres) | DS-08 §2.1.1 |
| Carte du livreur | pins bleus livraisons, orange Pick-up, violets remise de lot | DS-06 §2.1, DAT §14 |
| Alertes flotte | bandeau prioritaire rouge / orange | DS-09 §2.1 |
| Boutons « Créer colis » | orange pour « + Créer colis », blanc pour « Créer colis + Échange » | DS-03 §3.1 |

Violet (pins de remise de lot) : `violet-700` `#6B21A8` sur `violet-100` (7,39:1).

### 3.4 Typographie

| Rôle | Police | Remarque |
| --- | --- | --- |
| Interface | **Inter** (400, 500, 600, 700) | Auto-hébergée via `@fontsource-variable/inter` (pas de Google Fonts). La maquette A ne la chargeait pas du tout. |
| Références, montants, codes | **JetBrains Mono** (500, 600), via `@fontsource-variable/jetbrains-mono` | `S4568765437`, `R1000000042`, montants, codes OTP, RIB |
| Arabe | **Noto Sans Arabic** | Q. 9 ; seulement si l'arabe est retenu (AV-02) |

Tous les chiffres en `font-variant-numeric: tabular-nums` (classe `tabular-nums`) pour que les colonnes de montants s'alignent.

| Niveau | Classe | Taille / interligne | Graisse |
| --- | --- | --- | --- |
| Titre de page (H1) | `text-2xl` | 24 / 32 px | 700 |
| Titre de section (H2) | `text-lg` | 18 / 28 px | 600 |
| Titre de carte ou de modale (H3) | `text-base` | 16 / 24 px | 600 |
| Corps, champs, cellules | `text-sm` | 14 / 20 px | 400 / 500 |
| Libellé de champ, méta, en-tête de tableau | `text-xs` | 12 / 16 px | 500 / 600 |
| Valeur de compteur (KPI) | `text-3xl` mono | 30 / 36 px | 700 |
| Montant de COD sur l'appli Livreur | `text-4xl` mono | 36 px minimum | 700 |

**Minimum 12 px.** Les maquettes descendent à 8, 9, 10 et 11 px (plus de 140 occurrences dans A) : à proscrire. Le corps passe de 12 px (maquettes) à 14 px, car le personnel travaille 8 heures par jour sur ces écrans. Les en-têtes de tableau restent en `text-xs uppercase tracking-wide`, repris des deux maquettes.

### 3.5 Espacement, rayons, ombres, bordures

- **Espacement** : grille de 4 px (échelle Tailwind). Marges de page `p-4 md:p-6 lg:p-8` ; intérieur de carte `p-5` (compacte `p-4`) ; espace entre cartes `gap-4` (`gap-6` entre blocs) ; pile de page `space-y-6`.
- **Rayons** (communs aux deux maquettes) :

| Élément | Rayon |
| --- | --- |
| Carte, modale, panneau | `rounded-2xl` (16 px) |
| Bouton, champ, menu, onglets segmentés | `rounded-xl` (12 px) |
| Puce d'icône, élément de liste | `rounded-lg` (8 px) |
| Pastille d'état, badge, avatar rond | `rounded-full` |
| Étiquette thermique | aucun (impression) |

- **Ombres** : carte `shadow-xs` + bordure 1 px ; menu, popover `shadow-lg` ; modale `shadow-2xl` ; bouton principal aucune ombre au repos. Pas d'ombre colorée.
- **Bordures** : 1 px `border` partout ; 2 px seulement pour l'élément **sélectionné** (carte radio, site choisi, carte cible) avec `brand-700` et un anneau `ring-2 ring-brand-500/20`.

### 3.6 Mouvement

| Usage | Durée | Courbe |
| --- | --- | --- |
| Survol, couleur | 150 ms | `ease-out` |
| Ouverture de modale, menu | 200 ms (fondu + `zoom-in-95`) | `cubic-bezier(0.16, 1, 0.3, 1)` |
| Fermeture | 150 ms | `ease-in` |
| Toast (entrée par le bas, maquette B) | 250 ms | `cubic-bezier(0.16, 1, 0.3, 1)` |

- `prefers-reduced-motion: reduce` : supprimer zoom, glissement et retournement ; garder le fondu.
- `animate-pulse` est réservé au **point « en direct »** (connexion temps réel). La maquette A le met sur toute la pastille RTRN : à ne pas reprendre.

### 3.7 Mode sombre

Prévu par le DAT (§13) et DS-03 (commutateur dans la barre latérale). Classe `.dark` sur `<html>`, **mémorisée** (Zustand persistant) et initialisée par `prefers-color-scheme` au premier lancement (la maquette A repartait toujours en clair). Les postes du dépôt et l'appli Livreur restent en clair par défaut (lisibilité en entrepôt et en plein soleil).

### 3.8 Plans (z-index)

| Plan | z-index |
| --- | --- |
| En-tête collant | 20 |
| Barre latérale | 30 |
| Menus déroulants, popovers | 40 |
| Modale et son voile | 50 |
| **Toasts** | **60** (dans la maquette B les toasts sont sous les modales : les erreurs de saisie y sont invisibles) |

---

## 4. Mise en œuvre (Tailwind v4 + shadcn/ui)

À placer dans `packages/ui/src/styles/globals.css` (DAT §17). **Appliqué le 08/12/2026** (questions 6 à 9), avec les polices importées par `@fontsource-variable/inter` et `@fontsource-variable/jetbrains-mono`. Variables au format shadcn/ui pour que ses composants héritent directement de la charte.

```css
@import "tailwindcss";
@import "tw-animate-css";

@custom-variant dark (&:where(.dark, .dark *));

@theme inline {
  --font-sans: "Inter", ui-sans-serif, system-ui, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, monospace;

  --color-brand-50: #fff7ed;
  --color-brand-100: #ffedd5;
  --color-brand-200: #fed7aa;
  --color-brand-300: #fdba74;
  --color-brand-400: #fb923c;
  --color-brand-500: #ea580c; /* officiel (open-questions n° 54) */
  --color-brand-600: #ea580c;
  --color-brand-700: #c2410c;
  --color-brand-800: #9a3412;
  --color-brand-900: #7c2d12;

  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-popover: var(--popover);
  --color-popover-foreground: var(--popover-foreground);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-secondary: var(--secondary);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --color-accent: var(--accent);
  --color-accent-foreground: var(--accent-foreground);
  --color-destructive: var(--destructive);
  --color-success: var(--success);
  --color-warning: var(--warning);
  --color-info: var(--info);
  --color-border: var(--border);
  --color-input: var(--input);
  --color-ring: var(--ring);

  --radius-lg: 0.5rem;
  --radius-xl: 0.75rem;
  --radius-2xl: 1rem;
}

:root {
  --background: #f8fafc;
  --foreground: #0f172a;
  --card: #ffffff;
  --card-foreground: #0f172a;
  --popover: #ffffff;
  --popover-foreground: #0f172a;
  --primary: #ea580c;            /* orange officiel : texte blanc 3,56:1 (n° 54) */
  --primary-foreground: #ffffff;
  --secondary: #f1f5f9;
  --secondary-foreground: #0f172a;
  --muted: #f1f5f9;
  --muted-foreground: #64748b;   /* minimum pour du texte */
  --accent: #fff7ed;
  --accent-foreground: #9a3412;
  --destructive: #be123c;
  --success: #047857;
  --warning: #b45309;
  --info: #1d4ed8;
  --border: #e2e8f0;
  --input: #8291a5;
  --ring: #ea580c;
  --radius: 0.75rem;
}

.dark {
  --background: #0b0f17;
  --foreground: #f1f5f9;
  --card: #151c2a;
  --card-foreground: #f1f5f9;
  --popover: #151c2a;
  --popover-foreground: #f1f5f9;
  --primary: #ea580c;            /* orange officiel, texte blanc comme en clair : 3,56:1 */
  --primary-foreground: #ffffff;
  --secondary: #1e293b;
  --secondary-foreground: #f1f5f9;
  --muted: #1e293b;
  --muted-foreground: #94a3b8;
  --accent: #2a1a10;
  --accent-foreground: #fdba74;
  --destructive: #fb7185;
  --success: #34d399;
  --warning: #fbbf24;
  --info: #60a5fa;
  --border: #273449;
  --input: #5b6b82;
  --ring: #fb923c;
}

body {
  background: var(--background);
  color: var(--foreground);
  font-variant-numeric: tabular-nums;
}
```

Règles d'implémentation :

- **Jamais de couleur en dur** (`bg-[#F27420]` apparaît 137 fois dans la maquette A, alors que ses jetons existaient) : toujours `bg-primary`, `text-brand-700`, `text-success`, etc.
- Variantes de composants avec `cva` et `cn()` (shadcn/ui) ; un seul `Button`, un seul `Badge`, un seul `Dialog`.
- Icônes : **lucide-react** (les deux maquettes), taille 16 px dans les boutons et tableaux, 20 px dans les en-têtes ; `aria-hidden` quand un texte accompagne l'icône.

---

## 5. Mise en page

### 5.1 Coquille du portail (`apps/portal`)

Reprise de la maquette A, conforme à DS-03 §2 (barre latérale, recherche globale, cloche, bouton « Passage au Pro »).

```text
┌──────────────┬───────────────────────────────────────────────────────────────┐
│ Logo         │ [Recherche globale S…, nom, téléphone]   [+ Créer colis] 🔔 👤 │  en-tête 64 px, collant
│──────────────│───────────────────────────────────────────────────────────────│
│ MENU         │ Fil d'Ariane                                                  │
│ ▣ Dashboard  │ Titre H1                                  [Action principale] │
│ ▣ Créer colis│ Sous-titre                                                    │
│ ▣ … (badges) │ ───────────────────────────────────────────────────────────── │
│              │ Contenu (max-w-7xl, centré)                                   │
│──────────────│                                                               │
│ Compte actif │                                                               │
│ Mode sombre  │                                                               │
└──────────────┴───────────────────────────────────────────────────────────────┘
   256 px
```

| Élément | Règle |
| --- | --- |
| Barre latérale | 256 px, fond carte, bordure `border-e` (pas `border-r`, pour l'arabe). Entrées `h-10 px-3 rounded-xl text-sm font-medium`, icône 16 px. **Actif** : `bg-brand-50 text-brand-800` + barre de 3 px `brand-600` côté début + `aria-current="page"` (la maquette mettait du blanc sur orange vif, 2,88:1). Survol `bg-slate-100`. Badges de compteur à droite (`rounded-full text-xs`). |
| Entrées du menu | Celles des SFD : 10 menus Lite (DS-03 §2), menus Pro (DS-04), Office (DS-05). Les fonctions Pro sont **visibles et verrouillées** chez un Lite (icône cadenas + infobulle), DAT §13. |
| Bas de barre latérale | Compte ou sous-compte actif (sélecteur si plusieurs boutiques, DS-04 §10), commutateur de mode sombre (`role="switch"`). La langue n'y figure qu'une fois l'arabe décidé. |
| En-tête | Recherche globale (largeur fluide, raccourci `/` ou `Ctrl+K`), bouton principal de création, cloche de notifications, menu utilisateur (profil, paramètres, **déconnexion**). Bouton « Passage au Pro Sender » chez un Lite (DS-03 §2). |
| Fil d'Ariane + titre | Sur **toutes** les pages (Paramètres n'en avait pas). |
| Contenu | `max-w-7xl mx-auto`, marges `p-4 md:p-6 lg:p-8` ; formulaires seuls `max-w-4xl`. |
| Pied de page d'état | Supprimé : ses textes étaient fictifs (« 1 200 colis/heure », liste de hubs). L'état de connexion temps réel va dans l'en-tête (point vert discret). |
| Navigation | Une **adresse par écran** (React Router) ; les filtres, l'onglet et la page du tableau sont dans l'adresse (DAT §13). La maquette A gardait tout en mémoire : ni lien direct, ni bouton retour, ni rafraîchissement. |

### 5.2 Points de rupture

| Largeur | Comportement |
| --- | --- |
| < 768 px (`md`) | Barre latérale en tiroir ; **une seule** barre collante (logo, recherche en icône, cloche, menu) ; tiroir fermé après chaque navigation, fermeture par Échap et par le voile, focus piégé. Tableaux remplacés par des cartes empilées pour les listes principales. |
| 768–1023 px | Barre latérale fixe ; grilles de compteurs en 2 colonnes. |
| ≥ 1024 px (`lg`) | Grilles de compteurs en 4 colonnes ; formulaire de création en 8 + 4 colonnes (récapitulatif collant). |

La maquette A superposait deux barres collantes sur mobile, gardait le tiroir ouvert après navigation et débordait à 375 px (champ de recherche fixe de 288 px). Capture : [a-30](screens/pro-sender/a-30-mobile-creation-colis.png), [a-31](screens/pro-sender/a-31-mobile-menu.png).

### 5.3 Grilles récurrentes

- Compteurs : `grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4`.
- Formulaire + récapitulatif : `grid-cols-1 lg:grid-cols-12 gap-6` (8 + 4), récapitulatif `sticky top-20`.
- Paires de champs : `grid-cols-1 md:grid-cols-2 gap-4`.
- En-tête de page : `flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b`.

### 5.4 Back-office et postes du dépôt (`apps/backoffice`)

Même coquille que le portail pour le personnel du siège et des agences, avec le **sélecteur d'agence** à la place du sélecteur de compte. Les postes du dépôt (quai, tri, débrief, DAT §13) utilisent un **mode plein écran** sans barre latérale :

- champ de scan unique, en haut, toujours actif, police mono 24 px ;
- panneau de résultat occupant l'écran, couleur de famille d'état en grand aplat + texte 32 px minimum (lisible à 2 m) ;
- raccourcis affichés à l'écran (`F2`, `F3`, `Échap`) ;
- sons : bip court (succès), double bip (attention), sirène bloquante (erreur grave), toujours doublés d'un message visuel.

*Aucune maquette de référence pour ces postes* : ces règles viennent du DAT et devront être confirmées par un prototype.

### 5.5 Application Livreur (`apps/driver`)

Pas couverte par les maquettes. Principes tirés de DAT §14 et DS-06 :

- cibles tactiles **48 dp minimum**, actions principales en bas de l'écran (pouce) ;
- **COD en très grand** sur la fiche colis, ancien COD barré et bandeau jaune en cas de modification (DAT §14) ;
- bandeau permanent d'état de synchronisation (à jour / N actions en attente / hors réseau) ;
- boutons désactivés avec leur raison visible (ex. « Retourné dépôt » grisé tant qu'aucun appel n'a été passé, DAT §14) ;
- STOP LIVRAISON : boutons de livraison désactivés, seul « Retourné dépôt » reste actif (DAT §14) ;
- bouton de scan flottant orange (DS-06), contraste maximal (mode clair en extérieur).

---

## 6. Catalogue de composants

Toutes les captures citées sont dans [screens/](screens/).

### 6.1 Boutons

| Variante | Classes (après jetons) | Usage |
| --- | --- | --- |
| Principal | `bg-primary text-primary-foreground hover:bg-brand-800 active:bg-brand-900` | Une seule action principale par zone |
| Secondaire | `bg-card border border-input text-foreground hover:bg-slate-50` | Annuler, actions de second rang |
| Discret | `text-slate-700 hover:bg-slate-100` | Actions de ligne, fermer |
| Danger | `bg-destructive text-white hover:bg-rose-800` | Annulation, opposition, suppression (avec confirmation) |
| Succès | `bg-emerald-700 text-white` | Réservé aux validations finales explicites |
| Lien | `text-brand-700 underline-offset-4 hover:underline` | Navigation dans un texte |
| Icône seule | `size-9 rounded-lg` + **`aria-label` obligatoire** | Imprimer, supprimer, déplier |

Tailles : `sm` `h-8 px-3 text-xs` (dense, tableaux), `md` `h-10 px-4 text-sm` (défaut), `lg` `h-12 px-6 text-base` (formulaire, mobile). Tous les boutons : `rounded-xl font-semibold`, icône 16 px à gauche (`gap-2`), **`focus-visible:ring-2 ring-ring ring-offset-2`**. Pendant un envoi : désactivé, icône remplacée par une roue `animate-spin`, libellé « Création… » ; `disabled:cursor-not-allowed disabled:opacity-50`.

### 6.2 Champs de saisie

- Structure : libellé au-dessus (`text-xs font-semibold text-slate-700`, relié par `htmlFor`/`id`) → champ `h-10 rounded-xl border border-input bg-card px-3 text-sm` → aide (`text-xs text-muted-foreground`) → erreur.
- Focus : `focus-visible:ring-2 ring-ring` **et** bordure `brand-600` (la maquette B n'avait qu'un changement de bordure).
- Erreur : bordure `rose-600`, message `text-xs text-rose-700` avec icône `alert-circle`, `aria-invalid="true"` et `aria-describedby` vers le message ; au clic sur « Valider », focus sur le premier champ en erreur et résumé en haut si plus de 3 erreurs.
- Obligatoire : astérisque `text-rose-700` + `aria-required`. Facultatif : mention « (facultatif) » plutôt que rien.
- Validation : React Hook Form + **les schémas Zod partagés** (`packages/contracts`, règle d'or 8). Messages en français dans i18next, jamais dans le schéma en dur. Validation au départ du champ (`mode: "onTouched"`) puis à chaque frappe.
- Préfixes / suffixes : `+216` devant le téléphone, `DT` après un montant, dans le champ (`ps-14` / `pe-10`, propriétés logiques).

**Champs propres à la Tunisie**

| Champ | Règle d'interface | Source métier |
| --- | --- | --- |
| Téléphone | Préfixe `+216` fixe, 8 chiffres, `inputMode="numeric"`, `autoComplete="tel-national"` ; au collage, retirer `+216`, `00216` et les espaces ; affichage groupé `98 450 123` | Format : schéma Zod partagé (DAT §13) |
| Gouvernorat → délégation | Deux listes liées ; **recherche à la saisie** (combobox shadcn) car certaines listes dépassent 20 délégations ; la délégation se vide quand le gouvernorat change | Référentiel `geo` (24 gouvernorats) |
| Montant (COD) | Saisie en dinars avec 3 décimales, `inputMode="decimal"`, virgule acceptée, convertie en millimes entiers ; pas d'icône `$` (la maquette A utilisait `DollarSign`) | Règle d'or 2 |
| RIB | 20 chiffres groupés `08 004 0001234567890 12`, contrôle de longueur à la saisie | Format bancaire tunisien ; saisi dans Settings (DS-03 §2) |
| Code à 5 lettres (REX) | 5 cases mono 56 × 64 px, majuscules, collage du code entier accepté | DS-03 §6.2 |

### 6.3 Sélection

- Liste courte (≤ 7) : groupe de **cartes radio** (taille Petit / Moyen / Grand, capture [a-02](screens/pro-sender/a-02-creation-colis.png)) avec anneau de focus visible sur la carte (`has-[:focus-visible]:ring-2`) ; la maquette cachait le bouton radio sans focus visible.
- Liste longue : combobox avec recherche.
- Bascule à deux ou trois choix : contrôle segmenté (`bg-slate-100 p-1 rounded-xl`, élément actif `bg-card shadow-xs`) avec `role="tablist"` / `aria-selected` s'il change de vue, `aria-pressed` s'il filtre.
- Interrupteur : composant `Switch` de shadcn (`role="switch"`, libellé cliquable relié). La maquette B n'avait pas de nom accessible et supprimait le focus.

### 6.4 Cartes compteurs (KPI)

Repris des deux maquettes ([a-01](screens/pro-sender/a-01-dashboard.png), [b-01](screens/wallet/b-01-wallet.png)) :

```text
┌──────────────────────────────────────┐
│ Libellé du compteur           [icône]│  text-sm font-medium text-slate-600 ; puce 36 px teintée
│ 1 248  colis                         │  text-3xl font-bold mono tabular-nums + unité text-sm
│ ▲ 12 % vs période précédente         │  text-xs ; flèche + signe, pas seulement la couleur
│ Voir les colis →                     │  lien optionnel vers la liste filtrée
└──────────────────────────────────────┘
```

- Toute la carte est un lien vers la liste filtrée correspondante (DS-03 §3.2 : compteurs filtrables par *Aujourd'hui, Cette semaine, Ce mois*).
- Le compteur mis en avant (ex. « Solde net disponible ») a une bordure 2 px `brand-200` et un fond `brand-50` léger ; un seul par rangée.
- Valeurs calculées par le serveur. La maquette A calculait un « taux de délivrabilité » en mélangeant colis et lots (9 % affiché).

### 6.5 Tableaux

- TanStack Table, **tri, filtres et pagination par le serveur** (DAT §13). En-tête non collant (il défile avec la page), `scope="col"`, `<caption>` (visible ou `sr-only`).
- En-tête : `bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600 h-10`. Lignes `h-14`, `divide-y divide-slate-100`, survol `bg-slate-50`.
- Colonnes : référence en mono `text-brand-700` cliquable ; montants **alignés à droite** en mono ; état en pastille (§6.6) ; actions à droite (`text-end`), icônes avec `aria-label`.
- Ligne extensible (lot → colis, capture [a-04](screens/pro-sender/a-04-flux-entrant.png)) : bouton `aria-expanded`, chevron qui pivote, sous-tableau sur fond `slate-50`.
- Barre au-dessus : recherche, filtres (dans l'adresse), période (calendriers début / fin, DS-03 §6.1), export.
- Sélection multiple (demande de Pick-up) : case dans la première colonne, barre d'actions groupées qui apparaît en bas.
- **États obligatoires** : squelette de 5 lignes au chargement ; vide (« Aucun colis créé aujourd'hui » + bouton « Créer un colis ») ; aucun résultat de filtre (« Aucun résultat pour “…” » + « Effacer les filtres ») ; erreur (message + « Réessayer »). La maquette A affichait le texte d'aide du champ de recherche à la place du message vide.
- Mobile : liste de cartes (référence + état en tête, destinataire, montant, action).

### 6.6 Pastilles, badges, étiquettes

- **Pastille d'état** : `inline-flex items-center gap-1.5 rounded-full border px-2.5 h-6 text-xs font-semibold` + icône 14 px + `CODE · Libellé` (§3.3). Une seule source : un composant `StatusBadge` alimenté par le code DS-01.
- **Badge de compteur** (menu, onglets) : `rounded-full min-w-5 h-5 px-1.5 text-xs font-semibold` ; au-delà de 99, « 99+ ». La pastille de la cloche de la maquette débordait dès 10.
- **Trust Score** (DS-04 §4.1) : pastille trois couleurs **avec le mot** (Fiable / Mitigé / Risque élevé) et une icône différente pour chaque niveau. Le détail s'ouvre dans un popover (capture [a-16](screens/pro-sender/a-16-popover-score-cod.png)). Ne pas afficher de pourcentage inventé ni l'appeler « Score Fraude » (voir §12).

### 6.7 Modales et confirmations

Captures : [a-10](screens/pro-sender/a-10-modale-etiquette-thermique.png), [a-11](screens/pro-sender/a-11-modale-otp-rex.png), [a-12](screens/pro-sender/a-12-modale-virement-express.png), [a-13](screens/pro-sender/a-13-modale-assurance.png), [a-17](screens/pro-sender/a-17-modale-reclamation.png), [a-18](screens/pro-sender/a-18-modale-site.png), [b-05](screens/wallet/b-05-modale-retrait-carte.png), [b-07](screens/wallet/b-07-modale-opposition.png).

- Composant `Dialog` de shadcn (Radix) : `role="dialog"`, `aria-modal`, titre relié, **focus piégé**, focus initial sur le premier champ (ou sur « Annuler » pour une action destructive), **Échap** et clic sur le voile ferment (sauf saisie en cours : demander confirmation), focus rendu au bouton d'origine, défilement de la page bloqué. Aucune modale des maquettes ne le faisait.
- Tailles : `sm` 448 px (confirmation), `md` 512 px (formulaire court), `lg` 672 px (aperçu, étiquettes), plein écran sur mobile ; `max-h-[90dvh]` avec corps défilant (la modale de retrait de B débordait sur petit écran).
- Structure (maquette A) : en-tête avec puce d'icône 44 px teintée + titre + sous-titre + bouton fermer (`aria-label="Fermer"`) ; corps `p-6 space-y-4` ; pied `bg-slate-50 border-t px-6 py-4` avec « Annuler » à gauche et l'action à droite.
- **Confirmation d'une action sensible** (argent, annulation, opposition) : rappel de l'objet et du montant dans le corps, bouton d'action qui répète le verbe et le montant (« Demander le virement de 2 500,000 DT »). Les en-têtes colorés de B (sombre pour l'argent, rouge pour l'irréversible) sont à reprendre.
- État remis à zéro à chaque ouverture (la modale de virement de A gardait l'ancien montant et l'ancienne erreur).

### 6.8 Retours visuels : toasts, bandeaux, notifications

- **Toast** (style de la maquette B, capture [b-04](screens/wallet/b-04-carte-gelee-toast.png)) : carte blanche, `border-s-4` de la couleur sémantique, icône, titre + message, bouton fermer ; en bas à droite (en bas, pleine largeur sur mobile) ; disparaît après 5 s sauf erreur ; **au-dessus des modales** (z 60) ; zone `aria-live="polite"` (`assertive` pour les erreurs). Bibliothèque : `sonner` (shadcn).
- Les erreurs de saisie ne vont **jamais** seulement dans un toast : elles sont sous le champ (§6.2).
- **Bandeau de succès** après création (maquette A) : fond `emerald-50`, icône, référence créée en mono, actions suivantes (« Imprimer l'étiquette », « Créer un autre colis »).
- **Centre de notifications** (cloche, capture [a-15](screens/pro-sender/a-15-notifications.png)) : non lues en gras avec point `brand-600`, icône par type, heure relative (« il y a 5 min ») avec heure exacte en infobulle, « Tout marquer comme lu », fermeture par Échap et clic extérieur. Contenu = flux de DS-03 §3.3.

### 6.9 Recherche globale

Capture [a-14](screens/pro-sender/a-14-recherche-globale.png). Combobox (`role="combobox"` + `listbox`), résultats groupés (Colis S…, Lots L…, Plaintes P…), navigation aux flèches, Entrée ouvre, Échap ferme ; état « Aucun résultat » ; résultats du serveur à partir de 2 caractères, avec un délai de 250 ms. Une référence complète scannée (douchette dans le champ) ouvre directement l'objet.

### 6.10 Assistant en étapes

Imposé par DS-03 §8.1 pour les plaintes (1. Numéro Tracking → 2. Type & Description → 3. Vos coordonnées → 4. Confirmation). Barre d'étapes en haut (numéro, libellé, état fait / en cours / à venir, `aria-current="step"`), boutons « Précédent » / « Suivant » en pied, validation par étape. La maquette A n'avait qu'une modale simple : à ne pas reprendre.

### 6.11 Import de fichier

Capture [a-03](screens/pro-sender/a-03-import-csv.png). Zone de dépôt qui est un **vrai bouton** (clavier + glisser-déposer), modèle téléchargeable, aperçu avec colonne d'état, **toutes** les erreurs d'une ligne listées (pas seulement la première), ligne en rouge **corrigeable sur place** (DS-03 §6 / DAT §13 « lignes en rouge »), compteurs valides / erreurs, bouton « Importer N colis » désactivé tant qu'il reste des erreurs bloquantes. Ne jamais remplacer silencieusement une valeur invalide (la maquette mettait 50 DT à la place d'un COD illisible). Le SFD prévoit un import **Excel** (DS-03 §2).

### 6.12 Étiquette et impression

Capture [a-10](screens/pro-sender/a-10-modale-etiquette-thermique.png). Le format est fixé par DS-04 §5 : **étiquette thermique 10 × 10 cm ou 10 × 15 cm** avec **QR Code haute densité** et code-barres `S4568765437`, ou planche A4 (4 bordereaux). Multi-cartons marqués `1/3, 2/3, 3/3`. Aperçu à l'écran fidèle, impression par une feuille de style `@media print` dédiée avec `@page { size: 100mm 150mm; margin: 0 }`. La maquette imprimait toute la page (`window.print()` sans style) et n'avait pas de QR Code.

### 6.13 Composants financiers (maquette B)

À réutiliser **pour la trésorerie décrite par les SFD seulement** (DS-04 §8, DS-03 §8.2) :

- **Grand livre / historique** (capture [b-01](screens/wallet/b-01-wallet.png)) : filtres en pastilles par catégorie, date mono, référence mono, montant aligné à droite avec signe `+` / `−` et couleur, solde après opération. À ajouter : période, pagination, état vide, export **respectant le filtre** (B exportait tout).
- **Pipeline de trésorerie** (DS-04 §8 : cash sur la route → en débrief → disponible) : trois compteurs reliés par des flèches, sur le modèle des trois soldes de B.
- **Récapitulatif de frais** (modale [b-05](screens/wallet/b-05-modale-retrait-carte.png)) : lignes libellé / montant, total en gras, sous l'action.

---

## 7. Écrans de référence

Chaque fiche : capture, SFD qui fait foi, ce qu'on garde, ce qu'on corrige.

### A-01 Dashboard

![Dashboard](screens/pro-sender/a-01-dashboard.png)

Variantes : [sombre](screens/pro-sender/a-20-dashboard-sombre.png), [arabe RTL](screens/pro-sender/a-21-dashboard-arabe-rtl.png). **SFD** : DS-03 §3 (Lite), DS-04 (Pro).

- **Garder** : salutation + action principale en haut à droite, rangée de 4 compteurs avec icône teintée, tableau des dernières expéditions avec référence orange, destinataire + téléphone, destination sur deux lignes, COD en mono, état, impression.
- **Corriger** : les 4 compteurs doivent être ceux de DS-03 §3.2 (EXCR / en cours / livrés / à vérifier) avec filtre de période ; ajouter l'anneau « Suivi Colis », la courbe hebdomadaire orange / noire et le flux de notifications (DS-03 §3.3) ; états DS-01 au lieu des états inventés ; références `S…` au lieu de `DPX-782194-TN` ; colonne Trust Score à trois niveaux au lieu de « Score Fraude 96 % ».

### A-02 Création de colis

![Création de colis](screens/pro-sender/a-02-creation-colis.png)

Variante : [sombre](screens/pro-sender/a-22-creation-colis-sombre.png). **SFD** : DS-03 §4 (Smart Paste, champs), DS-04 §4.1 (Trust Score, Order ID, catalogue, ouverture du colis, fragile, créneau, tarifs par taille, assurance, échange).

- **Garder** : formulaire en sections numérotées (Destinataire, Expédition) + récapitulatif financier collant à droite qui se met à jour en direct ; cartes radio de taille avec le supplément affiché ; compteur de cartons avec aperçu des étiquettes ; insertions rapides dans la note d'adresse ; case assurance qui ouvre une confirmation.
- **Corriger** : ajouter les champs du SFD absents (Order ID, catalogue, autorisation d'ouverture, fragile, créneau Matin / Après-midi, nature de l'article en échange) et le **Smart Paste** (DS-03 §4.1) ; tarifs et frais lus dans les paramètres du serveur (la maquette les écrivait en dur dans 3 fichiers) ; aucun téléphone pré-rempli ; libellés reliés aux champs ; compteur de cartons avec `aria-label` ; « Créer et imprimer » comme action secondaire.

### A-03 Import groupé

![Import CSV](screens/pro-sender/a-03-import-csv.png)

**SFD** : DS-03 §2 « Importation Excel », DS-04. Voir §6.11.

### A-04 Flux Entrant (retours, REX)

![Flux Entrant](screens/pro-sender/a-04-flux-entrant.png)

**SFD** : DS-03 §6, DS-04 §7.

- **Garder** : encart qui explique le protocole du code à 5 lettres ; onglets segmentés Tous / RTRN / REX avec compteurs ; ligne de lot extensible montrant les colis, motifs et tentatives ; bouton « Accepter le lot ».
- **Corriger** : ajouter PRTR, le filtre de période et le bouton **DÉTAILS** (DS-03 §6.1) ; séparer lots retours et lots d'échange (DS-04 §7) ; contrôle par scan des colis du lot avant acceptation (DS-04 §7) ; pas d'animation sur la pastille RTRN.

### A-11 Code à 5 lettres (REX)

![Modale code REX](screens/pro-sender/a-11-modale-otp-rex.png)

**SFD** : DS-03 §6.2, DS-04 §7.

- **Garder** : grandes cases mono pour les 5 lettres, bouton « Copier », rappel du livreur et du véhicule, consigne en encart ambre.
- **Corriger** : c'est **le livreur** qui saisit le code sur son application pour passer le lot en REX ; le bouton marchand « Valider la réception (Passer à REX) » de la maquette contredit le SFD et ne doit pas exister. Le code est aussi envoyé par SMS au responsable désigné. Annoncer « Code copié » (`aria-live`).

### A-05 Trésorerie (Bank)

![Trésorerie](screens/pro-sender/a-05-tresorerie.png)

Modale : [virement](screens/pro-sender/a-12-modale-virement-express.png). **SFD** : DS-03 §8.2, DS-04 §8.

- **Garder** : trois soldes en tête dont le disponible mis en avant, action « Demander un virement » répétée en haut et dans le compteur, historique avec brut / frais / net.
- **Corriger** : onglets **Virements espèces** et **Chèques clients** (photo du chèque, circuit `CHQ_*`) ; pipeline en 3 temps ; historique des **états financiers F…** avec téléchargement Excel et facture PDF (DS-03 §8.2) ; supprimer le « Fast-Cash » payant (1,2 %, minimum 5 DT), absent des SFD ; la demande de virement entre dans la file Finance (DS-03 §8.2), pas d'exécution immédiate.

### A-06 Plaintes

![Plaintes](screens/pro-sender/a-06-reclamations.png)

Modale : [nouvelle plainte](screens/pro-sender/a-17-modale-reclamation.png). **SFD** : DS-03 §8.1, DS-10.

- **Garder** : tableau des tickets avec référence du colis liée, pastilles de priorité et d'état.
- **Corriger** : assistant en 4 étapes (§6.10) au lieu de la modale ; références `P…` ; types de plainte de DS-03 §8.1 ; photo obligatoire si « Endommagement visible » ; états et couleurs jaune / bleu / vert du SFD ; le marchand ne marque pas lui-même une plainte « résolue » (c'est le SAV).

### A-07 Sites de ramassage (multi-sites)

![Multi-sites](screens/pro-sender/a-07-multi-sites.png)

Modale : [nouveau site](screens/pro-sender/a-18-modale-site.png). **SFD** : DS-04 §10.

- **Garder** : grille de cartes de site sélectionnables (bordure 2 px + anneau), monogramme, adresse / créneau / contact avec icônes, pastille Actif / Inactif.
- **Corriger** : séparer « site par défaut » et « site sélectionné » ; empêcher la sélection d'un site inactif ; modifier et supprimer un site ; confirmation avant désactivation.

### A-08 Paramètres

![Paramètres](screens/pro-sender/a-08-parametres.png)

**SFD** : DS-03 §2 (Mon Profil, RIB, passage en PRO).

- **Garder** : cartes thématiques empilées en `max-w-4xl`.
- **Corriger** : fil d'Ariane et ombres comme les autres pages ; champs contrôlés réellement enregistrés ; RIB et passage au Pro (DS-03 §9.2) ; message d'enregistrement en toast.

### A-30 / A-31 Mobile

![Mobile](screens/pro-sender/a-30-mobile-creation-colis.png) ![Menu mobile](screens/pro-sender/a-31-mobile-menu.png)

Le portail doit être « adapté au téléphone et installable » (AV-07, DAT §13). Voir §5.2.

### B-01 Wallet et grand livre (maquette B)

![Wallet](screens/wallet/b-01-wallet.png)

Autres captures : [carte virtuelle](screens/wallet/b-02-carte-virtuelle.png), [verso](screens/wallet/b-03-carte-verso.png), [carte bloquée + toast](screens/wallet/b-04-carte-gelee-toast.png), [retrait vers carte](screens/wallet/b-05-modale-retrait-carte.png), [virement RIB](screens/wallet/b-06-modale-retrait-rib.png), [opposition](screens/wallet/b-07-modale-opposition.png), [mobile](screens/wallet/b-30-mobile.png).

- **Garder (style)** : bandeau d'identité du compte, soldes en très gros chiffres mono, grand livre filtrable, toasts à bordure colorée, modale à en-tête sombre pour l'argent et rouge pour l'irréversible, récapitulatif de frais, interrupteur et curseur soignés.
- **Ne pas reprendre (fonctions)** : cartes de paiement Droppex Pay, co-marquage bancaire, recharge de carte, plafond, opposition, affichage du numéro de carte et du CVV : **rien de cela n'existe dans les SFD** (§12).

---

## 8. Formats d'affichage

| Donnée | Format | Exemple | Règle |
| --- | --- | --- | --- |
| Montant | espace fine comme séparateur de milliers, virgule, 3 décimales, `DT` | `1 420,000 DT` | Millimes entiers en base ; DAT §13 « 0,000 DT ». Les maquettes écrivaient `185.000 DT`, `8620.000` ou `TND` : à uniformiser. |
| Montant négatif | signe moins typographique | `−7,000 DT` | Jamais seulement en couleur |
| Pourcentage | virgule, espace insécable | `92,4 %` | |
| Date | `JJ/MM/AAAA` | `07/12/2026` | Fuseau `Africa/Tunis` toujours (DAT §9), quel que soit le fuseau du navigateur |
| Date et heure | `JJ/MM/AAAA HH:mm` | `07/12/2026 08:30` | Heure exacte en infobulle sur les heures relatives |
| Heure relative | « à l'instant », « il y a 5 min », « hier à 14:10 » | | Au-delà de 7 jours : date complète |
| Téléphone | `+216 98 450 123` | | Stocké en 8 chiffres |
| Référence | préfixe DS-01 + 10 chiffres, mono, sans espace | `S4568765437`, `L4568765437`, `R1000000042`, `P…`, `F…`, `E…` | Copiable d'un clic ; carton `S4568765437-1/3` |
| Code à 5 lettres | majuscules espacées | `K P M X Z` | |
| Taille de colis | libellé du SFD | Petit / Moyen / Grand | Jamais l'énumération brute (`moyen`, `LIVRAISON`) |

Formateurs uniques dans `shared/` (puis `packages/i18n`) avec `Intl.NumberFormat("fr-TN")` et `Intl.DateTimeFormat("fr-TN", { timeZone: "Africa/Tunis" })`.

---

## 9. Langues et écriture de droite à gauche

- **Français seul au lancement**, code prêt pour l'arabe (AV-02, proposition non tranchée). L'anglais de la maquette A n'est demandé nulle part (Q. 10).
- Aucun texte en dur : tout passe par i18next (DAT §13), y compris messages d'erreur Zod, options de liste, notifications et textes d'aide. La maquette A avait des textes hors dictionnaire et des clés réutilisées à contresens (ex. « Effectué » pour une plainte résolue).
- Pluriels par i18next (`_one`, `_other`, et les 6 formes arabes) ; jamais `+ "s"`.
- `<html lang dir>` mis à jour au changement de langue (la maquette laissait `lang="en"`).
- **Propriétés logiques uniquement** : `ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `border-s`, `border-e`, `text-start`, `text-end`. Pas de `left`/`right` ni de paire `ltr:`/`rtl:` quand une propriété logique existe.
- Icônes directionnelles (chevrons, flèches) retournées en RTL (`rtl:rotate-180`) ; icônes non directionnelles inchangées.
- Numéros, références et montants isolés (`<bdi>` ou `dir="ltr"`) pour ne pas être réordonnés dans une phrase arabe.

---

## 10. Accessibilité

Cible : **WCAG 2.2 niveau AA**.

| Exigence | Règle Droppex | Défaut constaté dans les maquettes |
| --- | --- | --- |
| Contraste du texte | ≥ 4,5:1 (≥ 3:1 au-delà de 18,66 px gras) ; voir les ratios du §3 | Blanc sur orange 2,88:1 ; `slate-400` 2,56:1 ; textes de 8 à 11 px |
| Contraste des éléments | Bordures de champ, focus, icônes seules ≥ 3:1 | |
| Focus visible | `focus-visible:ring-2 ring-ring ring-offset-2` sur **tout** élément interactif | Aucun style de focus sur les boutons de A ; `outline-none` dans B |
| Clavier | Tout est faisable au clavier ; ordre logique ; Échap ferme ; flèches dans les menus et listes | Zone d'import, résultats de recherche et cartes radio inaccessibles au clavier |
| Noms accessibles | Libellé relié à chaque champ ; `aria-label` sur chaque bouton icône | Libellés non reliés (sauf un) ; hamburger, fermer, imprimer sans nom |
| États | `aria-current`, `aria-expanded`, `aria-pressed`, `aria-selected`, `aria-invalid`, `role="switch"` | Absents |
| Annonces | Toasts et messages d'erreur dans une zone `aria-live` | Aucune annonce |
| Cibles | ≥ 24 × 24 px partout (WCAG 2.5.8), **44 px** sur mobile, **48 dp** sur l'appli Livreur | Boutons de 24 à 32 px |
| Mouvement | `prefers-reduced-motion` respecté | Non géré |
| Structure | Un seul `h1`, titres sans saut de niveau, `<main>`, `<nav>`, `<header>` | Sauts `h1` → `h3` |
| Tableaux | `<caption>`, `scope`, en-tête pour la colonne d'actions | Absents |

Contrôle automatique conseillé à l'étape des tests : `@axe-core/playwright` sur chaque écran (DAT §19), sans l'ajouter avant demande.

---

## 11. Corrections apportées aux maquettes

Synthèse de l'analyse ; chaque ligne est appliquée dans les sections précédentes.

| # | Constat | Maquette | Correction |
| --- | --- | --- | --- |
| 1 | Deux oranges différents (`#F27420`, `#FF6B00`) et dégradé du logo à part | A, B | Une seule échelle `brand` (§3.1), valeur de base `#EA580C` (Q. 6, n° 54) |
| 2 | Jetons de couleur définis mais jamais utilisés ; hex en dur partout | A, B | Jetons shadcn obligatoires (§4) |
| 3 | Texte blanc sur orange vif (2,9:1) | A, B | Orange officiel plus foncé `#EA580C` (3,56:1, décision n° 54, §3.1) |
| 4 | Logo : dégradé SVG dupliqué par identifiant, rendu vide sur ordinateur (voir [a-01](screens/pro-sender/a-01-dashboard.png), cercle blanc en haut à gauche) ; `stopColor` dans le fichier SVG (rendu noir) ; jambages du « p » coupés | A | Fichiers vectoriels du logo officiel (fournis le 09/12/2026, Q. 6 : `packages/ui/assets/droppex-logo.svg`, composant `DroppexLogo`), `useId()` pour les identifiants SVG |
| 5 | Police Inter déclarée mais jamais chargée | A | Polices auto-hébergées (§3.4) |
| 6 | Textes de 8 à 11 px | A, B | Minimum 12 px, corps 14 px (§3.4) |
| 7 | Navigation sans adresse : pas de lien direct ni retour | A | React Router, filtres dans l'adresse (§5.1) |
| 8 | Aucune modale accessible (focus, Échap, rôle) | A, B | `Dialog` shadcn (§6.7) |
| 9 | Toasts sous les modales, seul canal d'erreur | B | Toasts z 60 + erreurs sous les champs (§6.8) |
| 10 | Aucun état vide, de chargement ni d'erreur | A, B | États obligatoires (§2, §6.5) |
| 11 | Mobile : deux barres collantes, tiroir qui reste ouvert, débordement | A | §5.2 |
| 12 | Mode sombre non mémorisé ; surfaces sombres indiscernables | A | §3.7, surface `#151C2A` |
| 13 | Textes hors dictionnaire, clés réutilisées à contresens, `lang="en"` fixe | A | §9 |
| 14 | Valeurs métier en dur (frais, assurance, plafonds) et dupliquées | A, B | Paramètres du serveur (règle d'or 7) |
| 15 | Argent déplacé sans confirmation ; code OTP pré-rempli | A, B | Confirmation récapitulative (§6.7) |
| 16 | Impression de toute la page, sans QR Code | A | §6.12 |
| 17 | Import qui remplace une valeur invalide et ne montre qu'une erreur | A | §6.11 |
| 18 | Animation permanente sur une pastille d'état | A | §3.6 |
| 19 | Classes Tailwind v4 avec le CDN v3 (ombres et flous sans effet), Tailwind et lucide par CDN | B | Build Vite, dépendances figées |

---

## 12. À ne pas reprendre

Fonctions ou contenus des maquettes **absents des SFD ou contraires à eux**. Décision [open-questions.md](../open-questions.md) Q. 10 : **ne pas les développer**, les SFD font foi.

| Élément | Maquette | Raison |
| --- | --- | --- |
| Wallet avec cartes de paiement « Droppex Pay » (physique, virtuelle, recharge, plafond, opposition, PIN, numéro et CVV) | B | Absent des SFD ; affichage du numéro et du CVV sans nouvelle authentification |
| Co-marquage d'une banque partenaire (logo et nom d'une banque réelle) | B | Aucun partenariat dans les SFD ; une marque tierce ne s'utilise pas sans accord |
| « Fast-Cash » : virement express payant (1,2 %, minimum 5 DT, sous 2 h) | A | Absent des SFD ; DS-03 §8.2 décrit une demande de virement dans la file Finance |
| Score COD en pourcentage, « Score Fraude », « 1.2M+ livraisons » | A | DS-04 §4.1 : Trust Score à trois couleurs ; chiffres inventés |
| États `CRÉÉ`, `RAMASSÉ`, `EN_TRANSIT`, `EN_LIVRAISON`, `LIVRÉ`, `RETOUR_RTRN` | A | Les états sont ceux de DS-01 |
| Références `DPX-782194-TN`, `LOT-RTRN-8841`, `COL-TN-…` | A, B | Préfixes DS-01 §2 |
| Validation REX par le marchand | A | Le livreur saisit le code (DS-03 §6.2) |
| Marquer une plainte « résolue » côté marchand | A | Résolution par le SAV (DS-03 §8.1, DS-10) |
| Anglais comme troisième langue | A | Non retenu (Q. 10) ; l'arabe est AV-02 |
| Pied de page « Core API v4.2.0 », « 1 200 colis/heure », liste de hubs, « +14.2 % » | A | Données fictives |
| Badges « DOS 4.0 » | A | Nom de version de maquette, sans valeur pour l'utilisateur |
| Appels à Gemini (`@google/genai`) | A | Hors stack (DAT §4) |

---

## 13. Liste de contrôle d'un écran

À cocher avant chaque revue (en plus de `pnpm typecheck` et `pnpm lint`) :

- [ ] L'écran correspond à une section de SFD citée dans la PR ; aucune règle métier inventée.
- [ ] Couleurs et rayons uniquement par jetons ; aucun hex en dur.
- [ ] Un seul bouton principal par zone ; actions sensibles confirmées avec récapitulatif.
- [ ] États DS-01 affichés par `StatusBadge` (code + libellé + icône).
- [ ] Montants, dates, téléphones et références au format du §8 ; heure de Tunisie.
- [ ] Squelette au chargement, état vide avec action suivante, état d'erreur avec « Réessayer ».
- [ ] Boutons désactivés pendant l'envoi.
- [ ] Tous les textes dans i18next ; propriétés CSS logiques ; rendu vérifié en `dir="rtl"`.
- [ ] Navigation complète au clavier, focus visible, Échap ferme les fenêtres.
- [ ] Chaque champ a un libellé relié ; chaque bouton icône a un `aria-label`.
- [ ] Contraste ≥ 4,5:1 pour le texte ; aucun texte sous 12 px.
- [ ] Rendu vérifié à 375 px, 768 px et 1440 px, en clair et en sombre.
- [ ] Ce qui est interdit par les droits ou l'offre est masqué ou verrouillé avec explication.
- [ ] Adresse de la page partageable : onglet, filtres et pagination dans l'URL.
