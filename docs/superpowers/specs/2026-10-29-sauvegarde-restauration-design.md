# Sauvegarde & restauration — « Protéger les données »

> Design doc. Racine : `/Users/baptiste/Documents/DEV/Ludobox`.
> Contexte : PWA React + Vite + TypeScript, IndexedDB via Dexie, design system « Tabletop pop » (`DESIGN.md`, `src/styles/tokens.css`), navigation à pile (`src/app/navigation/`).
> Maquettes de référence (fragments HTML, style de l'app) : `docs/superpowers/mockups/2026-10-29-sauvegarde/`.
> Issu d'un brainstorm du 2026-10-29 ; chaque décision est marquée **[Baptiste]** (validée en conversation) ou **[rédacteur]** (choix du rédacteur, renversable).

## 1. Pourquoi

Toutes les données de Ludobox vivent dans IndexedDB, sur un seul téléphone, sans aucune copie ailleurs. Baptiste a déjà **perdu l'intégralité de son journal** : l'app, installée sur l'écran d'accueil, ne montrait pas une mise à jour (le service worker se mettait à jour en silence), il l'a désinstallée puis réinstallée pour forcer la nouvelle version, et le système a effacé le stockage de l'app avec elle.

Deux leçons :

1. **Aucun réglage technique n'empêche une désinstallation d'effacer les données.** La seule protection est une copie **hors de l'app**, faite régulièrement.
2. **La cause de la réinstallation était une mise à jour invisible.** Le bandeau « Nouvelle version disponible », déjà spécifié (`docs/superpowers/specs/2026-07-01-pwa-update-prompt-design.md`, branche `feat/pwa-update-prompt`), supprime la raison même de réinstaller. Il fait partie de ce chantier et se livre **en premier**.

Le produit reste un journal personnel, simple, où l'on ajoute un jeu et consigne une partie le plus vite possible. La sauvegarde doit protéger sans alourdir.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs**

- Depuis la Collection, en deux gestes, produire **un fichier unique** contenant tout (jeux, joueurs, parties, participations) et le sortir de l'app via la feuille de partage du téléphone (Fichiers, iCloud Drive, Mail…).
- **Restaurer** ce fichier sur n'importe quel téléphone (nouveau, ou réinstallé), en remplaçant le contenu de l'app.
- Toujours savoir **de quand date la dernière copie** et **ce qui n'est pas encore à l'abri**, avec un **rappel** visible mais calme quand la copie devient ancienne.
- Réduire les effacements silencieux du navigateur en demandant le **stockage persistant** (filet secondaire, pas la protection principale).

**Non-objectifs (V1 de ce chantier)**

- Synchronisation cloud, compte utilisateur, sauvegarde automatique en arrière-plan (impossible sans serveur ni geste utilisateur).
- Fusion de deux sources (fichier + contenu actuel), restauration partielle, choix de ce qu'on exporte.
- Chiffrement du fichier, autres formats (CSV…), historique des sauvegardes dans l'app.
- Accès à la sauvegarde depuis l'onglet Joueurs ou depuis une fiche.

**Anti-objectifs (ce qui ferait rater le chantier même s'il « marche »)**

- Ralentir la consignation d'une partie : **aucune** fenêtre, aucun rappel bloquant après un enregistrement.
- Un rappel qui devient du bruit (toujours affiché, ou affiché quand il n'y a rien à perdre).
- Un écran qui ressemble à un tableau de bord ou à des réglages système ; on reste dans le vocabulaire chaleureux de l'app.
- Un état d'erreur anxiogène. Un fichier invalide se dit en une phrase claire, sans jargon.

## 3. Contraintes

- Mobile-first 390 px, hors-ligne, sans backend. Cible principale : **iOS Safari, PWA installée sur l'écran d'accueil** ; doit aussi fonctionner sur Android Chrome et, en repli, sur desktop (Playwright tourne sur Chromium desktop).
- Design system « Tabletop pop » : tokens de `src/styles/tokens.css` uniquement, signature (contours encre, ombres dures) via `src/ui/styles/signature.module.css`, polices Baloo 2 / Hanken Grotesk. Cibles tactiles ≥ 44 px, WCAG 2.1 AA, jamais la couleur seule.
- **Invariant projet : les statistiques et compteurs sont calculés à la lecture, jamais stockés.** Le nombre de « parties pas encore à l'abri » se recalcule à chaque lecture ; la seule donnée persistée en plus est la **date de la dernière sauvegarde**.
- Textes en français, ton du produit (`PRODUCT.md`).
- Conventions existantes : feature dans `src/features/<nom>/` (fichiers plats `X.tsx` + `X.module.css` + `X.test.tsx`, `index.ts`), logique pure testable sans UI, repositories Dexie en fabriques `createXRepository(db)`, read-models à dépendances injectables, EN dans le domaine / FR à la frontière UI.

## 4. Ce qui a été décidé

### 4.1 Emplacement : une icône en haut de la Collection **[Baptiste]**

- Une **icône ronde** (44 px, surface blanche, contour encre 2 px, ombre douce `2px 2px 0`, glyphe engrenage) à droite du titre « Collection », dans l'en-tête de premier niveau. Elle ouvre l'écran **Sauvegarde**. Elle n'apparaît **que** sur la Collection, pas sur Joueurs **[rédacteur]**.
- Quand le **rappel** est actif (règle §4.5) : un **point coral** sur l'icône, et une **ligne de rappel** sous le bouton « Ajouter un jeu », au-dessus de la liste : bloc crème-rehaussé (`--bg-cream-raised`), contour encre 2 px, rayon 16, un disque coral avec glyphe, un titre Baloo (« Dernière sauvegarde il y a 34 jours » ou « Aucune sauvegarde pour l'instant »), une sous-ligne Hanken (« 12 parties ajoutées depuis. » ou « 40 parties ne vivent que sur ce téléphone. »), l'intitulé « SAUVEGARDER » et, tout à droite, une **croix « Me le rappeler plus tard »** (cible 44 px). Même anatomie que le bandeau « Nouvelle version disponible » de la spec PWA : texte, action, croix.
- Le bloc porte **deux commandes** : la zone principale (disque, textes, « SAUVEGARDER ») est un bouton qui ouvre l'écran Sauvegarde **[rédacteur]** (un tap de plus que lancer le partage directement, mais un seul comportement à expliquer et le retour d'état se fait au bon endroit) ; la croix **reporte le rappel** **[Baptiste]** : le bloc disparaît pour **7 jours** **[rédacteur]**, puis revient si la situation n'a pas changé. Le **point coral sur l'icône reste** pendant le report **[rédacteur]** : on ferme le rappel, pas la vérité, et il reste un chemin silencieux vers l'écran.
- Le rappel ne pousse jamais le bouton « Ajouter un jeu » plus bas : il se glisse **sous** lui.
- Le reste du temps, la Collection est **inchangée**.

Rejetés : un troisième onglet « Réglages » (un onglet permanent pour une action rare, point facile à ignorer) et un bloc permanent en bas de la liste (passe sous le pli, alourdit l'écran le plus visité).

### 4.2 L'écran « Sauvegarde » **[Baptiste]**

Écran de détail empilé sur la Collection (nouveau `Screen` kind, barre du bas masquée comme pour tout détail), en-tête `BackHeader` avec titre « Sauvegarde ». De haut en bas :

1. **Dernière sauvegarde** (traitement « compteur intime », sans carte, aligné à gauche) : libellé de section Hanken uppercase « DERNIÈRE SAUVEGARDE », puis une ligne Baloo ExtraBold 30 px, une sous-ligne Hanken 14 muted, et une **pastille d'état** (pilule, icône + texte, jamais la couleur seule).
2. **Bouton principal** coral « Sauvegarder maintenant » (icône partage), suivi d'une aide Hanken muted : « Crée un fichier avec tous tes jeux, joueurs et parties, puis ouvre le partage du téléphone : Fichiers, iCloud Drive, ou un mail à toi-même. »
3. **Section « RESTAURER »** : bouton secondaire (surface blanche, contour encre 2 px, rayon 16, Baloo 16, **sans ombre** : il n'est pas l'action principale) « Restaurer depuis un fichier… », suivi de l'aide « Remplace tout le contenu de l'app par celui du fichier. Pour un nouveau téléphone, ou après une réinstallation. »
4. En pied, une ligne muted : « Dans l'app aujourd'hui : 5 jeux · 12 joueurs · 40 parties » (compté à la lecture).

**États de la zone « Dernière sauvegarde »** (`N` = parties pas encore à l'abri, §4.5 ; « app vide » = 0 jeu **et** 0 joueur **et** 0 partie **[rédacteur]**) :

| Situation | Ligne Baloo | Sous-ligne | Pastille |
|---|---|---|---|
| App vide (jamais sauvegardé ou non) | « Jamais » / date relative | « Rien à mettre à l'abri pour l'instant » | aucune ; bouton principal **dormant** (style désactivé du CTA) **[rédacteur]** |
| Jamais sauvegardé, jeux ou joueurs présents, 0 partie | « Jamais » | « Tes jeux et joueurs ne vivent que sur ce téléphone » | coral, glyphe info : « Pas encore à l'abri » **[rédacteur]** |
| Jamais sauvegardé, N ≥ 1 | « Jamais » | « 40 parties ne vivent que sur ce téléphone » | coral, glyphe info : « 40 parties pas encore à l'abri » |
| Sauvegardé, N ≥ 1 | « Aujourd'hui » / « Hier » / « Il y a 34 jours » | « Le 25 septembre · 12 parties ajoutées depuis » | coral : « 12 parties pas encore à l'abri » |
| Sauvegardé, N = 0 | idem | « Le 29 octobre à 21 h 14 · rien d'ajouté depuis » | teal, glyphe check : « Tout est à l'abri » |

La pastille dit la vérité à tout moment (dans la limite de ce que l'app sait détecter, §4.5) ; le **rappel** sur la Collection, lui, obéit au seuil de §4.5. L'état se calcule dans une fonction **pure** à partir de `{ lastBackupAt, unsavedCount, totals }` **[rédacteur]**.

Les totaux (« Dans l'app aujourd'hui : 5 jeux · 12 joueurs · 40 parties », et les compteurs de la feuille de restauration) comptent **tous les joueurs, archivés compris** : c'est ce qui part dans le fichier et ce qui en revient. L'onglet Joueurs, lui, continue de ne compter que les actifs ; la différence est assumée **[rédacteur]**.

### 4.3 Sauvegarder **[Baptiste]**

- Un tap sur « Sauvegarder maintenant » construit le fichier (§5.1) et ouvre la **feuille de partage** du téléphone (Web Share API avec fichier). L'utilisateur choisit la destination (Fichiers / iCloud Drive, Mail, AirDrop…).
- **Repli** quand le partage de fichiers n'est pas disponible (desktop, navigateur ancien) : téléchargement classique du fichier **[rédacteur]**.
- La sauvegarde est **considérée faite** quand le partage aboutit (promesse résolue) ou que le téléchargement a été déclenché ; l'app enregistre alors la date, et l'écran passe à l'état « Tout est à l'abri ». Un partage annulé ne change rien, sans message d'erreur **[rédacteur]**.
- Pas de toast, pas de confirmation supplémentaire : le changement d'état de l'écran est la confirmation **[rédacteur]**.

### 4.4 Restaurer **[Baptiste]**

- « Restaurer depuis un fichier… » ouvre le **sélecteur de fichiers** du système (fichiers `.json`).
- L'app **lit et vérifie** le fichier (§5.2) **avant** toute écriture. Fichier invalide → une phrase sous le bouton secondaire, ton calme, pastille coral : « Ce fichier n'est pas une sauvegarde Ludobox. » ou « Cette sauvegarde est incomplète ou abîmée. »
- Fichier valide → **feuille de confirmation** (même coquille que les suppressions : voile, poignée, disque coral 64 px avec glyphe dossier, titre Baloo « Restaurer cette sauvegarde ? », bouton coral, « Annuler » discret) dont le corps présente le contenu du fichier **en compteurs, sans carte** (variante retenue) :
  - une ligne Baloo SemiBold 17 px : « Sauvegarde du 25 septembre 2026 » ;
  - **trois compteurs** côte à côte, séparés par des traits d'encre 2 px : nombre Baloo ExtraBold 34 px au-dessus d'un libellé Hanken ExtraBold uppercase 11 px (« JEUX », « JOUEURS », « PARTIES ») ; même famille que `StatSummary` ;
  - l'avertissement, **séparé visuellement**, précédé d'un glyphe « i » coral (comme les indices de validation des formulaires) : « Tout ce qui est dans l'app aujourd'hui sera remplacé par ce contenu. »
- « Restaurer » **remplace tout** le contenu de l'app par celui du fichier, en une transaction, puis ramène à la **Collection** (racine) qui se recalcule. Pas de toast **[rédacteur]** : le sous-titre de la Collection (« 5 jeux · 28 parties consignées ») et l'écran Sauvegarde (« Tout est à l'abri ») en témoignent.
- **Pas de fusion** : plus simple à comprendre et à vérifier, et c'est exactement ce qu'il faut sur un nouveau téléphone. La feuille dit clairement ce qui sera écrasé.

### 4.5 Le rappel **[Baptiste]**

- **Parties pas encore à l'abri (N)** : parties dont la date de création (`Play.createdAt`) est **postérieure** à la dernière sauvegarde ; toutes les parties si aucune sauvegarde n'a jamais été faite. Compté à la lecture.
- **Limites acceptées, documentées** : les modifications ou suppressions faites après la sauvegarde ne comptent pas ; les **jeux et joueurs ajoutés** après la sauvegarde non plus (`Game` et `Player` n'ont pas d'horodatage de création, et on n'en ajoute pas dans ce chantier). Les parties sont la valeur du journal ; si cette limite se révèle gênante à l'usage, la correction sera d'ajouter un `createdAt` aux jeux et joueurs **[rédacteur]**.
- **Le rappel est actif** sur la Collection (point coral + ligne) quand **N ≥ 1 et** (aucune sauvegarde **ou** dernière sauvegarde datant de **plus de 14 jours**).
- Il disparaît dès qu'une sauvegarde aboutit.
- **Report (« Me le rappeler plus tard ») [Baptiste]** : la croix du bloc pose `reminderSnoozedUntil = maintenant + 7 jours` **[rédacteur]**. Tant que cette date n'est pas passée, le **bloc** est masqué ; le **point** sur l'icône, lui, suit la règle normale (il reste). Passée cette date, le bloc revient si la règle est toujours vraie. Une sauvegarde réussie efface le report. Le report ne se cumule pas (une nouvelle croix repousse simplement de 7 jours).

### 4.6 Nouveau téléphone **[Baptiste]**

- L'état vide de la Collection (dés, « Aucun jeu pour l'instant », bouton « Ajouter un jeu ») gagne, sous le bouton, un **lien discret** (style `CancelLink` : Hanken Bold 15 muted, 44 px) avec glyphe dossier : « J'ai une sauvegarde à restaurer ».
- Ce lien ouvre **directement** le sélecteur de fichiers, puis la même feuille de confirmation, par-dessus la Collection **[rédacteur]** (deux gestes au lieu de quatre ; le flux de restauration est partagé avec l'écran Sauvegarde).
- L'icône d'en-tête est présente mais **sans point** (rien à perdre).

### 4.7 Stockage persistant **[Baptiste, filet secondaire]**

Au démarrage de l'app, demander une fois `navigator.storage.persist()` (silencieux, sans UI, résultat ignoré). Cela réduit les purges automatiques du navigateur ; ça n'empêche pas une désinstallation. Aucune interface.

## 5. Détails de comportement (choix du rédacteur, renversables)

### 5.1 Le fichier de sauvegarde

- **Format** : JSON, UTF-8. Nom : `ludobox-sauvegarde-AAAA-MM-JJ.json` (date locale du jour).
- **Contenu** :

```json
{
  "format": "ludobox-backup",
  "version": 1,
  "exportedAt": "2026-10-29T20:14:03.000Z",
  "counts": { "games": 5, "players": 12, "plays": 40, "participations": 118 },
  "data": {
    "games": [ { "id": "…", "name": "Catan", "type": "competitive", "minPlayers": 3, "maxPlayers": 4, "durationMin": 90 } ],
    "players": [ { "id": "…", "name": "Camille", "status": "active" } ],
    "plays": [ { "id": "…", "gameId": "…", "playedAt": "2026-10-25T00:00:00.000Z", "createdAt": "2026-10-25T21:03:11.000Z", "note": "…", "coopResult": "success" } ],
    "participations": [ { "id": "…", "playId": "…", "playerId": "…", "score": 10, "isWinner": true } ]
  }
}
```

- Les enregistrements sont ceux des quatre tables, **tels quels** (y compris joueurs archivés), les `Date` sérialisées en ISO 8601 et relues en `Date` à l'import. `counts` est redondant par confort de lecture humaine ; à l'import, ce sont les tableaux qui font foi.
- `version` est la version du **format de fichier**. Un futur changement de domaine incrémente la version et ajoute une migration à l'import ; un fichier d'une version inconnue (plus récente) est refusé avec le message « incomplète ou abîmée » générique, adapté si besoin.

### 5.2 Vérification à l'import

Une fonction **pure** `parseBackup(text) → { ok: true, backup } | { ok: false, code }` :

- `INVALID_FORMAT` : JSON illisible, ou `format !== 'ludobox-backup'` → « Ce fichier n'est pas une sauvegarde Ludobox. »
- `UNSUPPORTED_VERSION` : `version` absente ou supérieure à celle connue → « Cette sauvegarde vient d'une version plus récente de Ludobox. »
- `CORRUPT` : tableaux manquants, champ obligatoire absent ou mal typé, date illisible, **référence cassée** (participation vers une partie ou un joueur absent, partie vers un jeu absent), identifiant en double → « Cette sauvegarde est incomplète ou abîmée. »

On **refuse** plutôt que de réparer (pas de suppression silencieuse d'orphelins) : une sauvegarde doit être digne de confiance ou ne pas être restaurée.

### 5.3 Écriture et date de dernière sauvegarde

- Nouvelle table Dexie **`settings`** (clé/valeur, `key` en clé primaire), schéma **version 2** (ajout additif : Dexie conserve les données existantes). Deux clés pour ce chantier : `lastBackupAt` (ISO ; absente = jamais sauvegardé) et `reminderSnoozedUntil` (ISO ; absente = pas de report). Ni l'une ni l'autre ne part dans le fichier de sauvegarde.
- **Restauration** = une transaction `rw` sur les quatre tables + `settings` : vider les quatre tables, `bulkAdd` les quatre tableaux du fichier, puis poser `lastBackupAt = backup.exportedAt` (tout ce qui est dans l'app est, par construction, dans ce fichier).
- **Sauvegarde réussie** = `lastBackupAt = exportedAt` du fichier qu'on vient de produire.
- Lecture pour l'écran et le rappel : un read-model `loadBackupStatus()` (dépendances injectables, comme `gameData`/`playersData`) qui renvoie `lastBackupAt`, `N`, les trois totaux (joueurs **tous statuts confondus**, via `playerRepository.getAll`), l'état d'écran (tableau §4.2) via une fonction pure, et le rappel via une fonction **pure** `backupReminder({ lastBackupAt, unsavedCount, snoozedUntil, now }) → { dot: boolean, callout: boolean }` (`dot` = règle de base ; `callout` = règle de base **et** pas de report en cours). La Collection le relit à chaque `focusNonce` (recompute-on-read), comme ses compteurs ; la croix écrit le report puis déclenche un rechargement local.

### 5.4 Partage et repli

- Construire un `File` (`type: 'application/json'`). Si `navigator.canShare?.({ files: [file] })` est vrai → `navigator.share({ files: [file], title: 'Sauvegarde Ludobox' })`. Résolution → sauvegarde faite. Rejet `AbortError` (annulation) → rien. Autre rejet → repli téléchargement.
- Repli : lien `<a download>` sur un `URL.createObjectURL`, révoqué ensuite ; déclenchement → sauvegarde faite.
- Le partage doit partir d'un **geste utilisateur** : la construction du fichier reste synchrone après le tap (les lectures Dexie se font **avant** d'ouvrir le partage si le navigateur l'exige ; le bâtisseur vérifie le comportement iOS, voir §8).

### 5.5 Navigation

- Nouveau kind de `Screen` : `{ kind: 'backup'; id: 'backup'; depth: 1 }`. Pas de garde de retour (rien d'en cours à perdre). La feuille de confirmation se ferme sur retour/voile comme les autres.
- Depuis l'état vide de la Collection, la restauration se joue **sans empiler d'écran** : sélecteur + feuille par-dessus la Collection ; après succès, la Collection se recalcule (bump de `focusNonce` ou rechargement local).

### 5.6 Formats de date affichés

- Relatif : « Aujourd'hui », « Hier », « Il y a N jours » (pas de semaines/mois : le nombre de jours est plus parlant et plus honnête).
- Absolu : « Le 25 septembre » (année omise si année courante), « Le 29 octobre à 21 h 14 » pour le jour même ; dans la feuille : « Sauvegarde du 25 septembre 2026 » (année toujours présente, il s'agit d'un fichier).
- Réutiliser `Intl.DateTimeFormat('fr-FR')` comme `formatLongDate`.

## 6. Composants et design system

À ajouter au kit (`src/ui/`, présentiels, tokens uniquement, testés isolément, exposés dans la `Gallery`) ; noms indicatifs, le bâtisseur tranche :

- **Bouton d'en-tête rond** (icône 44 px, blanc, contour 2 px, ombre `--shadow-soft`, option `badge` pour le point coral). Première action placée dans un en-tête de premier niveau : `ScreenHeader` gagne un emplacement `trailing`.
- **Bloc de rappel** (callout crème-rehaussé) : disque coral + titre Baloo + sous-ligne + intitulé d'action, rendus comme un `<button>` principal, plus un **second `<button>` croix** (44 px, glyphe `Cross` existant, `aria-label` « Me le rappeler plus tard ») à droite. Même anatomie que l'`UpdateBanner` de la spec PWA ; si l'`UpdateBanner` est construit en premier, partager la coquille.
- **Pastille d'état** : pilule icône + texte, tons `teal` / `coral` (généralisation de `ResultChip` ou composant frère).
- **Compteurs** : rangée de 2 à 3 compteurs séparés par un trait d'encre (généralisation de `StatSummary`, ou composant frère `Counters` si généraliser coûte plus qu'il ne rapporte).
- **Bouton secondaire** : surface blanche, contour encre 2 px, rayon 16, Baloo 16, sans ombre, ≥ 52 px. Premier bouton secondaire plein du kit ; il ne doit **pas** ressembler au CTA dormant (contour encre franc, texte encre, surface blanche, là où le dormant est putty + contour faint).
- **Feuille de confirmation** : `BottomSheet` accepte un contenu riche à la place du `body` texte (ou un composant frère `RichBottomSheet` si l'API actuelle doit rester simple), pour accueillir la date + compteurs + avertissement.
- Glyphes à ajouter dans `src/ui/icons/` : engrenage, partage (flèche sortante), dossier-restauration, info (cercle i).

`DESIGN.md` reçoit une section **« Sauvegarde »** décrivant ces composants et les états de l'écran (le document est le compagnon écrit du fichier Paper ; la mise à jour du fichier Paper lui-même n'est pas dans ce chantier).

## 7. Textes (français, ton de l'app)

- Icône : `aria-label` « Sauvegarde » ; avec rappel : « Sauvegarde — 12 parties pas encore à l'abri ».
- Bloc de rappel : « Dernière sauvegarde il y a 34 jours » / « Aucune sauvegarde pour l'instant » · « 12 parties ajoutées depuis. » / « 40 parties ne vivent que sur ce téléphone. » · « SAUVEGARDER » · croix `aria-label` « Me le rappeler plus tard ».
- Écran : titre « Sauvegarde » · « DERNIÈRE SAUVEGARDE » · « Jamais » · « Rien à mettre à l'abri pour l'instant » · « Tes jeux et joueurs ne vivent que sur ce téléphone » · « 40 parties ne vivent que sur ce téléphone » · « Sauvegarder maintenant » · « Restaurer depuis un fichier… » · aides de §4.2 · « Dans l'app aujourd'hui : 5 jeux · 12 joueurs · 40 parties » · pastilles « Pas encore à l'abri » / « 12 parties pas encore à l'abri » / « Tout est à l'abri ».
- Feuille : « Restaurer cette sauvegarde ? » · « Sauvegarde du 25 septembre 2026 » · « JEUX / JOUEURS / PARTIES » · « Tout ce qui est dans l'app aujourd'hui sera remplacé par ce contenu. » · « Restaurer » · « Annuler ».
- Erreurs : « Ce fichier n'est pas une sauvegarde Ludobox. » · « Cette sauvegarde est incomplète ou abîmée. » · « Cette sauvegarde vient d'une version plus récente de Ludobox. »
- État vide : « J'ai une sauvegarde à restaurer ».
- Pluriels via `plural()` existant (« 1 partie pas encore à l'abri »).

## 8. Accessibilité

- Tous les contrôles ≥ 44 px ; l'icône d'en-tête et le bloc de rappel sont de vrais `<button>` avec libellés complets ; le point coral est décoratif (`aria-hidden`), son sens est porté par le libellé.
- Pastilles et compteurs : icône + texte / nombre + libellé, jamais la couleur seule. Contrastes : texte crème sur teal/coral déjà conformes ; vérifier le glyphe info coral sur crème (≥ 3:1 non-texte) et ajouter les paires nouvelles à `contrast.test.ts` si de nouvelles couleurs apparaissent (aucune n'est attendue).
- Feuille : `role="dialog"`, `aria-modal`, libellée par son titre (coquille existante). Erreurs d'import en `role="alert"`.
- Aucune animation nouvelle ; `prefers-reduced-motion` sans objet.

## 9. Ordre de livraison

1. **Bandeau « Nouvelle version disponible »** : implémenter la spec existante sur sa branche, livrer. (Prérequis produit : plus de raison de réinstaller.)
2. **Couche données** : table `settings` (schéma v2), `backupRepository` (export, `restoreAll` transactionnel, `lastBackupAt`), fonctions pures `serializeBackup` / `parseBackup` / `backupReminder` / comptage de N, read-model `loadBackupStatus`.
3. **Écran Sauvegarde** + kind de navigation + partage/repli + flux de restauration (sélecteur, vérification, feuille, erreurs).
4. **Collection** : icône d'en-tête avec point, bloc de rappel, lien de l'état vide (flux de restauration partagé).
5. **Stockage persistant** au démarrage.
6. **`DESIGN.md`** section Sauvegarde, `Gallery` enrichie, recette.

Chaque étape suit le rituel du projet : build → recette (tests + checklist) → factorisation (`/code-review`, `/simplify`) → commit.

## 10. Tests et recette

**Unitaires (Vitest)**

- `serializeBackup` / `parseBackup` : aller-retour exact (dates comprises), chaque code d'erreur (format, version, champs manquants, types, références cassées, doublons d'id).
- `backupReminder` : jamais sauvegardé + N ≥ 1 → actif ; N = 0 → inactif ; 13 jours → inactif ; 15 jours → actif ; bornes. Report : `callout` faux et `dot` vrai pendant les 7 jours, `callout` de retour après ; report ignoré quand la règle de base est fausse ; sauvegarde réussie → report effacé.
- Comptage de N : `createdAt` strictement postérieur à `lastBackupAt` ; toutes les parties si jamais sauvegardé.
- `backupRepository.restoreAll` sur fake-indexeddb : remplace tout (ce qui existait disparaît), atomique (un fichier invalide à l'écriture ne laisse pas d'état intermédiaire), pose `lastBackupAt = exportedAt`. Migration de schéma v1 → v2 conserve les données.
- Formats de date relatifs/absolus.
- Composants du kit (RTL) : états de l'écran Sauvegarde (quatre lignes du tableau §4.2), bouton principal dormant quand l'app est vide, feuille de restauration (compteurs + avertissement), erreurs d'import, bloc de rappel et icône avec/sans point, lien de l'état vide.

**E2E (Playwright, Chromium desktop)**

- Export : clic « Sauvegarder maintenant » → événement `download`, nom `ludobox-sauvegarde-AAAA-MM-JJ.json`, contenu JSON conforme aux fixtures seedées (`window.__ludobox`). La config Playwright émule un mobile sur Chromium desktop, qui peut exposer `navigator.share` : prévoir une **couture de test** (par exemple via le seam dev `window.__ludobox`) pour forcer le repli téléchargement en e2e.
- Import : `setInputFiles` d'un fichier valide → feuille avec les bons compteurs → « Restaurer » → Collection affichant les données du fichier ; fichier invalide → message, rien n'a changé.
- Rappel : seed de parties sans sauvegarde → point + bloc visibles ; croix « Me le rappeler plus tard » → bloc disparu, point toujours là ; après export → les deux disparus.
- a11y : `expectNoSeriousA11yViolations` sur l'écran Sauvegarde et sur la Collection avec rappel.

**Recette manuelle (checklist de sortie)**

- [ ] iPhone, PWA installée : « Sauvegarder maintenant » ouvre la feuille de partage ; « Enregistrer dans Fichiers » dépose le `.json` ; l'écran passe à « Tout est à l'abri ».
- [ ] iPhone : annuler le partage ne change rien.
- [ ] iPhone : « Restaurer depuis un fichier… » ouvre Fichiers, le fichier choisi est reconnu, la feuille affiche les bons nombres, la restauration remplace tout et ramène à la Collection.
- [ ] Désinstaller puis réinstaller l'app, restaurer depuis le lien de l'état vide : le journal revient à l'identique (record, classement, historique, joueurs archivés).
- [ ] Android Chrome : mêmes parcours.
- [ ] Desktop : repli téléchargement.
- [ ] `npm test`, `npm run lint`, `npm run build` verts.

## 11. Hors périmètre / suite

- **Préremplissage de la nouvelle partie avec les joueurs de la dernière partie** : chantier suivant, spec séparée.
- Fusion de sauvegardes, sauvegarde automatique, cloud : non prévus.
- Mise à jour du fichier Paper : à faire à la main par Baptiste si souhaité ; `DESIGN.md` reste la source écrite.

## 12. Laissé au bâtisseur

- Noms et découpage exacts des composants et fichiers (`src/features/backup/`, `src/ui/…`), API précise de `ScreenHeader.trailing` et de la feuille à contenu riche.
- Détails CSS dans le cadre des tokens et de la signature.
- Détection fine des capacités de partage selon navigateurs et gestion du geste utilisateur sur iOS (lire les données avant ou après le tap).
- Icônes SVG (tracés main, `currentColor`, comme les autres).
- Structure interne du `settings` au-delà de `lastBackupAt`.
