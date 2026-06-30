# Fiche partie — autocomplete ouvert au focus + suggestions de joueurs récents

> Design doc. Racine : `/Users/baptiste/Documents/DEV/Ludobox`.
> Cible : `src/features/play-form/` (Brique 7, Fiche partie). Prérequis : briques 0–7 livrées.

## But

Lors de l'ajout (ou l'édition) d'une partie, **au clic / focus** sur le champ « Ajouter un
joueur », ouvrir **automatiquement** l'autocomplete pour proposer jusqu'à **3 joueurs récents** —
afin de les sélectionner **sans avoir à taper leur nom**. Aujourd'hui le popover n'apparaît qu'une
fois qu'on a commencé à taper (`trimmedQuery.length > 0`), ce qui oblige à connaître et saisir le
nom.

Périmètre volontairement restreint : un confort de saisie. La partie reste **illimitée** en nombre
de participants ; seule la **liste de suggestions** est plafonnée à 3.

## Décisions (validées en brainstorming)

1. **« Limite à 3 joueurs »** = la liste de suggestions affichée à l'ouverture est plafonnée à **3**.
   Aucun plafond sur le nombre de participants de la partie.
2. **« Joueurs récents »** suit une **chaîne de repli** à trois niveaux, distincts, dans l'ordre,
   jusqu'à atteindre 3 :
   1. joueurs récents **de ce jeu précis** (priorité) ;
   2. puis joueurs récents **tous jeux confondus** ;
   3. puis, à défaut d'historique, joueurs actifs en **ordre alphabétique**.
3. Le comportement s'applique en mode **create et edit** (même champ, même UX).

## Architecture & flux

Trois couches, chacune testable isolément (cohérent avec `playDraft`, `stats`, `playersData`) :

```
loadPlayForm (async, db)        →  expose deux listes d'ids ordonnées par récence
  ├─ gameRecentPlayerIds  : récence des participations de CE jeu
  └─ globalRecentPlayerIds: récence des participations tous jeux confondus

buildRecentSuggestions (pur)    →  fusionne les listes + actifs alphabétiques,
                                   exclut les joueurs déjà ajoutés, cape à 3

PlayForm (UI)                   →  ouvre au focus, ferme au clic-dehors / Échap ;
                                   champ vide → 3 suggestions ; en frappe → recherche actuelle
```

Récence = tri `playedAt` desc puis `createdAt` desc — déjà fourni par
`sortPlaysForHistory` (`src/domain/stats.ts:205`), à réutiliser.

## Périmètre détaillé

### 1. Lecture en masse — `playRepository.listAll`

Ajouter une méthode triviale `listAll(): Promise<Play[]>` ⇒ `db.plays.toArray()` (le repo fait déjà
ce `toArray()` en interne dans `countByGame`, `src/db/playRepository.ts:212` — c'est cohérent).
L'exporter dans l'objet retourné.

`participationRepository.getAll()` existe déjà (`src/db/participationRepository.ts:18`) — réutilisé tel
quel.

### 2. `loadPlayForm` — calcul de récence (`src/features/play-form/playFormData.ts`)

- Étendre `PlayFormDeps.plays` avec `'listAll'` et `PlayFormDeps.participations` avec `'getAll'`
  (les deux repos les fournissent ; aucune autre signature ne change).
- Charger **une fois** toutes les parties (`plays.listAll()`) et toutes les participations
  (`participations.getAll()`), puis dériver les deux ordres de récence en **un seul passage** :
  - grouper les participations par `playId` ;
  - trier toutes les parties via `sortPlaysForHistory` ;
  - parcourir les parties triées ; pour chacune, ajouter ses `playerId` (distincts) à
    `globalRecentPlayerIds`, et — si `play.gameId === gameId` — à `gameRecentPlayerIds`.
  - Ce **double dérivé en deux lectures en masse remplace** le N+1 `listByPlay` envisagé
    initialement : impact net **plus faible**.
- Extraire un helper pur `computeRecency(allPlays, allParticipations, gameId)` →
  `{ gameRecentPlayerIds, globalRecentPlayerIds }`, partagé par les modes create et edit (testable
  sans la db).
- `LoadedPlayForm` gagne deux champs : `gameRecentPlayerIds: string[]`, `globalRecentPlayerIds: string[]`.
  (Ids bruts, statut non filtré ici ; le filtrage « actifs » est fait par le helper UI, source de
  vérité unique = `activePlayers`.)

### 3. Helper pur de suggestions — `buildRecentSuggestions`

Nouveau module testé (p. ex. `src/features/play-form/recentSuggestions.ts`).

```
buildRecentSuggestions({
  gameRecentPlayerIds, globalRecentPlayerIds,
  activePlayers,        // Player[]  (source de vérité du statut + nom)
  addedIds,             // Set<string> des playerId déjà dans le draft
  limit = 3,
}): AutocompletePlayer[]
```

Algorithme — concaténer dans l'ordre, en sautant les ids déjà retenus / déjà ajoutés / non actifs :

1. `gameRecentPlayerIds`
2. `globalRecentPlayerIds`
3. ids des `activePlayers` triés **alphabétiquement** (réutiliser `sortPlayersByName`,
   `src/features/players/playersData.ts:34`)

S'arrêter à `limit`. Mapper chaque id → `{ id, name, color: avatarColorForName(name) }`. Pur,
déterministe, aucune dépendance db.

### 4. Câblage UI — `PlayForm` (`src/features/play-form/PlayForm.tsx:375-388`)

- **État** `popoverOpen: boolean` (init `false`) + une `ref` sur le conteneur `.addPlayer`.
- **Ouvrir** : `onFocus` du `AddPlayerField` → `setPopoverOpen(true)`. `onChange` (frappe) ouvre
  aussi (cas : on a fermé via Échap puis on retape).
- **Fermer** : clic/tap **hors** du conteneur `.addPlayer` (listener `document` `pointerdown`, monté
  via `useEffect` tant que `popoverOpen`), et touche **Échap**. **Pas** de fermeture sur `blur` —
  évite la course blur/clic et le clignotement clavier sur mobile (l'ouverture est pilotée par
  l'état, pas par le focus).
- **Liste affichée** :
  `suggestions = trimmedQuery ? candidates : buildRecentSuggestions({...})`.
  - Champ **vide** → 3 suggestions récentes, **sans** ligne « Créer » (`onCreate` non passé car
    `canCreate` exige déjà une saisie non vide).
  - **En frappe** → comportement **actuel inchangé** : `candidates` (tous les actifs hors ajoutés)
    filtrés par `Autocomplete` + ligne « Créer » si nom inédit. **Pas** de cap à 3 sur la recherche.
- **Rendu** du `<Autocomplete>` si `popoverOpen && (suggestions.length > 0 || canCreate)` — n'affiche
  jamais une boîte vide.
- **Sélection enchaînée** : après `addExisting` / `addNew`, `query` se vide (déjà le cas) et le
  popover **reste ouvert** ; la liste récente se recalcule (le joueur ajouté disparaît via `addedIds`)
  → on peut piquer les 3 récents en quelques taps. Quand il ne reste rien à suggérer, le garde de
  rendu masque le popover.

### 5. Composants inchangés

- `Autocomplete` (`src/ui/Autocomplete.tsx`) : gère **déjà** `query === ''` (liste tous les
  `players`, sans ligne « Créer ») — aucun changement.
- `AddPlayerField` / `TextField` : `TextField` **relaie déjà** `onFocus` via `...rest`
  (`src/ui/TextField.tsx:48`) — aucun changement de composant.

## Cas limites

- **Jeu sans historique** (1ʳᵉ partie) → niveaux 1 & 2 vides → repli alphabétique (≤3 actifs).
- **Aucun joueur actif** → suggestions vides → popover masqué ; la frappe + « Créer » reste
  disponible.
- **Joueurs archivés** : exclus des suggestions (intersection avec `activePlayers` dans le helper),
  même s'ils apparaissent dans des participations passées.
- **Tous les récents déjà ajoutés** → la liste se complète via les niveaux suivants, sinon se vide →
  popover masqué.
- **Mode edit** : la partie courante est dans `listAll` → ses participants sont en tête de récence et
  déjà ajoutés → naturellement exclus.

## Accessibilité / mobile

- Cibles tactiles des lignes ≥56px (déjà le cas, `Autocomplete.module.css`).
- Échap ferme le popover ; le focus reste géré par le navigateur (pas de refocus forcé → pas de
  clignotement du clavier mobile).
- Pas de refonte combobox ARIA dans ce périmètre : le popover garde `role="listbox"` / `role="option"`
  existants. (Amélioration `aria-expanded`/`aria-controls` notée hors-périmètre.)

## Tests

**Unitaires (`vitest`)**

- `computeRecency` : ordre par récence (`playedAt`/`createdAt`), distinct, séparation
  game vs global, parties multiples.
- `buildRecentSuggestions` : priorité jeu→global→alphabétique ; exclusion des `addedIds` ;
  exclusion des archivés ; cap à 3 ; repli alphabétique quand pas d'historique ; dédoublonnage entre
  niveaux.

**Intégration (`PlayForm.test.tsx`)**

- Focus du champ **vide** ⇒ jusqu'à 3 options récentes **du bon jeu** (seed : parties de ce jeu +
  d'un autre, vérifier la priorité).
- Repli alphabétique quand le jeu n'a pas d'historique.
- Sélection **enchaînée** : cliquer une suggestion l'ajoute, la retire des suggestions, le popover
  reste exploitable.
- Clic **hors** du champ ⇒ popover fermé.
- **Non-régression** : la frappe (`'Lé'`) montre toujours la recherche complète + « Créer » ; les
  tests existants restent verts (ils tapent tous dans le champ, chemin additif).

## Impact

- **+1 méthode repo triviale** (`playRepository.listAll`), réutilise `participations.getAll`.
- **2 lectures en masse** au chargement du formulaire (remplacent un N+1) → impact faible.
- Aucun changement de schéma db, aucun token, aucun composant `ui/` modifié.

## Hors-périmètre

- Plafond du nombre de participants (la partie reste illimitée).
- Refonte ARIA combobox (`aria-expanded`/`aria-controls`/navigation clavier ↑↓ dans la liste).
- Persistance d'un « score de récence » (invariant projet : ne jamais stocker de stat dérivée — tout
  est recalculé à la lecture).
