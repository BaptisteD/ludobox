# Fiche partie — autocomplete ouvert au focus + suggestions récentes — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Au focus du champ « Ajouter un joueur » d'une partie, ouvrir l'autocomplete avec jusqu'à 3 joueurs récents (de ce jeu → tous jeux → alphabétique), sélectionnables sans saisie.

**Architecture:** Trois couches pures et testables. (1) `playRepository.listAll` lit toutes les parties en masse. (2) Deux helpers purs dans `recentSuggestions.ts` : `computeRecency` dérive les ordres de récence (jeu + global) depuis parties + participations ; `buildRecentSuggestions` fusionne récence + actifs alphabétiques, exclut les déjà-ajoutés, cape à 3. (3) `loadPlayForm` expose les ids de récence ; `PlayForm` ouvre le popover au focus et le ferme au clic-dehors / Échap.

**Tech Stack:** React 19, TypeScript, Vite, Dexie (IndexedDB), Vitest + Testing Library, fake-indexeddb.

**Spec :** `docs/superpowers/specs/2026-06-12-play-form-suggestions-recentes-design.md`

---

## Structure des fichiers

- **Créer** `src/features/play-form/recentSuggestions.ts` — deux fonctions pures : `computeRecency`, `buildRecentSuggestions`.
- **Créer** `src/features/play-form/recentSuggestions.test.ts` — tests unitaires des deux helpers.
- **Modifier** `src/db/playRepository.ts` — ajouter `listAll()`.
- **Modifier** `src/db/playRepository.test.ts` — test de `listAll`.
- **Modifier** `src/features/play-form/playFormData.ts` — champs `gameRecentPlayerIds`/`globalRecentPlayerIds` sur `LoadedPlayForm`, deps `plays.listAll` + `participations.getAll`, appel `computeRecency`.
- **Modifier** `src/features/play-form/playFormData.test.ts` — test de récence sur `loadPlayForm`.
- **Modifier** `src/features/play-form/PlayForm.tsx` — état d'ouverture, focus-open, clic-dehors/Échap, liste de suggestions.
- **Modifier** `src/features/play-form/PlayForm.test.tsx` — tests d'intégration (focus, repli, sélection enchaînée, fermeture).

Conventions : repos factory-injectables testés sur `new LudoboxDB(...)` ; logique métier pure testée sans db ; `vitest run` ; commits conventionnels.

---

## Task 1 : `playRepository.listAll`

**Files:**
- Modify: `src/db/playRepository.ts` (lecture en masse + export)
- Test: `src/db/playRepository.test.ts`

- [ ] **Step 1: Écrire le test qui échoue**

Ajouter ce `describe` à la fin de `src/db/playRepository.test.ts` :

```ts
describe('playRepository.listAll', () => {
  it('returns every play across all games', async () => {
    const a = await competitiveGame();
    const b = await games.create({ name: 'Risk', type: 'competitive' });
    await plays.create({
      gameId: a.id,
      participations: [{ playerId: 'p1', isWinner: true, score: 1 }],
    });
    await plays.create({
      gameId: b.id,
      participations: [{ playerId: 'p2', isWinner: true, score: 2 }],
    });

    const all = await plays.listAll();
    expect(all).toHaveLength(2);
    expect(all.map((p) => p.gameId).sort()).toEqual([a.id, b.id].sort());
  });
});
```

- [ ] **Step 2: Lancer le test, vérifier l'échec**

Run: `npx vitest run src/db/playRepository.test.ts -t "returns every play across all games"`
Expected: FAIL — `plays.listAll is not a function`.

- [ ] **Step 3: Implémenter**

Dans `src/db/playRepository.ts`, ajouter la fonction juste après `listByGame` (≈ ligne 204) :

```ts
  /** Every play, all games. Bulk read for read-time derivations (e.g. recency). */
  function listAll(): Promise<Play[]> {
    return db.plays.toArray();
  }
```

Puis l'exposer dans l'objet retourné (≈ ligne 226) :

```ts
  return { create, update, get, listByGame, listAll, countByGame, remove };
```

- [ ] **Step 4: Lancer le test, vérifier le succès**

Run: `npx vitest run src/db/playRepository.test.ts`
Expected: PASS (tout le fichier vert).

- [ ] **Step 5: Commit**

```bash
git add src/db/playRepository.ts src/db/playRepository.test.ts
git commit -m "feat(play-repo): listAll — bulk read of every play"
```

---

## Task 2 : helper pur `computeRecency`

**Files:**
- Create: `src/features/play-form/recentSuggestions.ts`
- Test: `src/features/play-form/recentSuggestions.test.ts`

- [ ] **Step 1: Écrire le test qui échoue**

Créer `src/features/play-form/recentSuggestions.test.ts` :

```ts
import { describe, expect, it } from 'vitest';
import type { Participation, Play } from '@/domain/types';
import { computeRecency } from './recentSuggestions';

const play = (id: string, gameId: string, playedAt: string): Play => ({
  id,
  gameId,
  playedAt: new Date(playedAt),
  createdAt: new Date(playedAt),
});

const part = (playId: string, playerId: string): Participation => ({
  id: `${playId}-${playerId}`,
  playId,
  playerId,
  score: null,
  isWinner: false,
});

describe('computeRecency', () => {
  it('orders player ids by play recency, distinct, scoped vs global', () => {
    const plays: Play[] = [
      play('old', 'catan', '2026-01-01'),
      play('mid', 'risk', '2026-03-01'),
      play('new', 'catan', '2026-06-01'),
    ];
    const parts: Participation[] = [
      part('old', 'lea'),
      part('old', 'tom'),
      part('mid', 'zoe'),
      part('new', 'lea'),
      part('new', 'max'),
    ];

    const { gameRecentPlayerIds, globalRecentPlayerIds } = computeRecency(
      plays,
      parts,
      'catan',
    );

    // catan newest-first: 'new' (lea, max) then 'old' (lea already seen, tom)
    expect(gameRecentPlayerIds).toEqual(['lea', 'max', 'tom']);
    // all newest-first: 'new'(lea,max) 'mid'(zoe) 'old'(lea seen, tom)
    expect(globalRecentPlayerIds).toEqual(['lea', 'max', 'zoe', 'tom']);
  });
});
```

- [ ] **Step 2: Lancer le test, vérifier l'échec**

Run: `npx vitest run src/features/play-form/recentSuggestions.test.ts`
Expected: FAIL — module `./recentSuggestions` introuvable / `computeRecency` non exporté.

- [ ] **Step 3: Implémenter**

Créer `src/features/play-form/recentSuggestions.ts` :

```ts
/**
 * Pure helpers deriving the "recent players" suggestions for the play form.
 * Nothing is stored (project invariant) — both functions recompute from inputs.
 */
import type { Participation, Play } from '@/domain/types';
import { sortPlaysForHistory } from '@/domain/stats';

export interface GameRecency {
  /** Player ids, most-recent-first, distinct — participations of one game. */
  gameRecentPlayerIds: string[];
  /** Same, across every game. */
  globalRecentPlayerIds: string[];
}

/**
 * Recency-ordered, de-duplicated player ids. Ordered by play recency
 * (`sortPlaysForHistory`: playedAt desc, createdAt desc). `gameId` scopes the
 * first list to one game; the second spans all games. Status is not filtered
 * here — the UI helper intersects with the active roster.
 */
export function computeRecency(
  plays: Play[],
  participations: Participation[],
  gameId: string,
): GameRecency {
  const partsByPlay = new Map<string, Participation[]>();
  for (const p of participations) {
    const list = partsByPlay.get(p.playId);
    if (list) list.push(p);
    else partsByPlay.set(p.playId, [p]);
  }

  const game: string[] = [];
  const global: string[] = [];
  const gameSeen = new Set<string>();
  const globalSeen = new Set<string>();

  for (const play of sortPlaysForHistory(plays)) {
    for (const part of partsByPlay.get(play.id) ?? []) {
      if (!globalSeen.has(part.playerId)) {
        globalSeen.add(part.playerId);
        global.push(part.playerId);
      }
      if (play.gameId === gameId && !gameSeen.has(part.playerId)) {
        gameSeen.add(part.playerId);
        game.push(part.playerId);
      }
    }
  }

  return { gameRecentPlayerIds: game, globalRecentPlayerIds: global };
}
```

- [ ] **Step 4: Lancer le test, vérifier le succès**

Run: `npx vitest run src/features/play-form/recentSuggestions.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/play-form/recentSuggestions.ts src/features/play-form/recentSuggestions.test.ts
git commit -m "feat(play-form): computeRecency — read-time recent-player ordering"
```

---

## Task 3 : helper pur `buildRecentSuggestions`

**Files:**
- Modify: `src/features/play-form/recentSuggestions.ts` (ajout d'une 2ᵉ fonction)
- Test: `src/features/play-form/recentSuggestions.test.ts` (ajout d'un `describe`)

- [ ] **Step 1: Écrire le test qui échoue**

Dans `src/features/play-form/recentSuggestions.test.ts`, étendre l'import et ajouter les tests :

```ts
// adapter la ligne d'import existante :
import { buildRecentSuggestions, computeRecency } from './recentSuggestions';
import type { Player } from '@/domain/types';

const player = (id: string, name: string): Player => ({
  id,
  name,
  status: 'active',
});

describe('buildRecentSuggestions', () => {
  const active = [
    player('lea', 'Léa'),
    player('tom', 'Tom'),
    player('zoe', 'Zoé'),
    player('max', 'Max'),
    player('ana', 'Ana'),
  ];

  it('prioritises game-recent, then global-recent, then alphabetical', () => {
    const out = buildRecentSuggestions({
      gameRecentPlayerIds: ['tom'],
      globalRecentPlayerIds: ['tom', 'zoe'],
      activePlayers: active,
      addedIds: new Set(),
    });
    // tom (game) → zoe (global, tom seen) → Ana (alphabetical first)
    expect(out.map((p) => p.id)).toEqual(['tom', 'zoe', 'ana']);
  });

  it('excludes already-added players', () => {
    const out = buildRecentSuggestions({
      gameRecentPlayerIds: ['tom', 'lea'],
      globalRecentPlayerIds: [],
      activePlayers: active,
      addedIds: new Set(['tom']),
    });
    expect(out.map((p) => p.id)).not.toContain('tom');
    expect(out[0].id).toBe('lea');
  });

  it('skips archived players (absent from activePlayers)', () => {
    const out = buildRecentSuggestions({
      gameRecentPlayerIds: ['ghost', 'lea'],
      globalRecentPlayerIds: [],
      activePlayers: active, // no 'ghost'
      addedIds: new Set(),
    });
    expect(out.map((p) => p.id)).not.toContain('ghost');
    expect(out[0].id).toBe('lea');
  });

  it('caps at the limit (default 3)', () => {
    const out = buildRecentSuggestions({
      gameRecentPlayerIds: ['lea', 'tom', 'zoe', 'max'],
      globalRecentPlayerIds: [],
      activePlayers: active,
      addedIds: new Set(),
    });
    expect(out.map((p) => p.id)).toEqual(['lea', 'tom', 'zoe']);
  });

  it('falls back to alphabetical active players when there is no history', () => {
    const out = buildRecentSuggestions({
      gameRecentPlayerIds: [],
      globalRecentPlayerIds: [],
      activePlayers: active,
      addedIds: new Set(),
    });
    // fr, accent-insensitive: Ana, Léa, Max (Tom, Zoé beyond the cap)
    expect(out.map((p) => p.name)).toEqual(['Ana', 'Léa', 'Max']);
  });

  it('assigns an avatar colour to each suggestion', () => {
    const out = buildRecentSuggestions({
      gameRecentPlayerIds: ['lea'],
      globalRecentPlayerIds: [],
      activePlayers: active,
      addedIds: new Set(),
    });
    expect(out[0].color).toBeTruthy();
  });
});
```

- [ ] **Step 2: Lancer le test, vérifier l'échec**

Run: `npx vitest run src/features/play-form/recentSuggestions.test.ts -t "buildRecentSuggestions"`
Expected: FAIL — `buildRecentSuggestions` non exporté.

- [ ] **Step 3: Implémenter**

Ajouter à la fin de `src/features/play-form/recentSuggestions.ts` (les imports `Player`, `avatarColorForName`, `AutocompletePlayer` sont nouveaux ; les ajouter en tête du fichier) :

En tête du fichier, compléter les imports :

```ts
import type { Participation, Play, Player } from '@/domain/types';
import { sortPlaysForHistory } from '@/domain/stats';
import { avatarColorForName, type AutocompletePlayer } from '@/ui';
```

Puis ajouter la fonction :

```ts
export interface RecentSuggestionsInput {
  gameRecentPlayerIds: string[];
  globalRecentPlayerIds: string[];
  activePlayers: Player[];
  addedIds: ReadonlySet<string>;
  limit?: number;
}

/**
 * The ≤`limit` players offered when the add-player field is focused but empty.
 * Priority: recent-for-this-game → recent-across-all-games → remaining active
 * players alphabetically (fr, accent-insensitive). Excludes already-added and
 * archived players (intersection with `activePlayers`); de-duplicates across tiers.
 */
export function buildRecentSuggestions({
  gameRecentPlayerIds,
  globalRecentPlayerIds,
  activePlayers,
  addedIds,
  limit = 3,
}: RecentSuggestionsInput): AutocompletePlayer[] {
  const byId = new Map(activePlayers.map((p) => [p.id, p]));
  const alphabetical = [...activePlayers]
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }) ||
        a.id.localeCompare(b.id),
    )
    .map((p) => p.id);

  const ordered = [
    ...gameRecentPlayerIds,
    ...globalRecentPlayerIds,
    ...alphabetical,
  ];

  const picked: AutocompletePlayer[] = [];
  const seen = new Set<string>();
  for (const id of ordered) {
    if (picked.length >= limit) break;
    if (seen.has(id) || addedIds.has(id)) continue;
    const player = byId.get(id); // undefined → archived/unknown → skip
    if (!player) continue;
    seen.add(id);
    picked.push({
      id: player.id,
      name: player.name,
      color: avatarColorForName(player.name),
    });
  }
  return picked;
}
```

- [ ] **Step 4: Lancer le test, vérifier le succès**

Run: `npx vitest run src/features/play-form/recentSuggestions.test.ts`
Expected: PASS (computeRecency + buildRecentSuggestions verts).

- [ ] **Step 5: Commit**

```bash
git add src/features/play-form/recentSuggestions.ts src/features/play-form/recentSuggestions.test.ts
git commit -m "feat(play-form): buildRecentSuggestions — tiered, capped suggestion list"
```

---

## Task 4 : exposer la récence depuis `loadPlayForm`

**Files:**
- Modify: `src/features/play-form/playFormData.ts`
- Test: `src/features/play-form/playFormData.test.ts`

- [ ] **Step 1: Écrire le test qui échoue**

Ajouter ce `describe` à `src/features/play-form/playFormData.test.ts` :

```ts
describe('loadPlayForm — recency', () => {
  it('exposes game-recent and global-recent player ids, newest first', async () => {
    const catan = await games.create({ name: 'Catan', type: 'competitive' });
    const risk = await games.create({ name: 'Risk', type: 'competitive' });
    const lea = await players.create({ name: 'Léa' });
    const tom = await players.create({ name: 'Tom' });
    const zoe = await players.create({ name: 'Zoé' });

    await plays.create({
      gameId: catan.id,
      playedAt: new Date('2026-01-01'),
      participations: [{ playerId: lea.id, isWinner: true, score: 1 }],
    });
    await plays.create({
      gameId: risk.id,
      playedAt: new Date('2026-03-01'),
      participations: [{ playerId: zoe.id, isWinner: true, score: 1 }],
    });
    await plays.create({
      gameId: catan.id,
      playedAt: new Date('2026-06-01'),
      participations: [{ playerId: tom.id, isWinner: true, score: 1 }],
    });

    const loaded = await loadPlayForm(
      { mode: 'create', gameId: catan.id },
      deps(),
    );
    // catan newest-first: tom (2026-06) then lea (2026-01)
    expect(loaded?.gameRecentPlayerIds).toEqual([tom.id, lea.id]);
    // all newest-first: tom (06) zoe (03) lea (01)
    expect(loaded?.globalRecentPlayerIds).toEqual([tom.id, zoe.id, lea.id]);
  });
});
```

- [ ] **Step 2: Lancer le test, vérifier l'échec**

Run: `npx vitest run src/features/play-form/playFormData.test.ts -t "exposes game-recent"`
Expected: FAIL — `gameRecentPlayerIds` est `undefined`.

- [ ] **Step 3: Implémenter**

Dans `src/features/play-form/playFormData.ts` :

a) Importer le helper (sous les imports `./playDraft`) :

```ts
import { computeRecency } from './recentSuggestions';
```

b) Étendre `LoadedPlayForm` :

```ts
export interface LoadedPlayForm {
  game: Game;
  activePlayers: Player[];
  initial: PlayDraftState;
  gameRecentPlayerIds: string[];
  globalRecentPlayerIds: string[];
}
```

c) Étendre `PlayFormDeps` (ajouter `listAll` et `getAll`) :

```ts
export interface PlayFormDeps {
  games: Pick<typeof gameRepository, 'get'>;
  players: Pick<typeof playerRepository, 'getAll' | 'getActive'>;
  plays: Pick<
    typeof playRepository,
    'get' | 'listByGame' | 'listAll' | 'create' | 'update'
  >;
  participations: Pick<
    typeof participationRepository,
    'listByPlay' | 'getAll'
  >;
}
```

d) Brancher la récence dans la branche **create** :

```ts
  if (screen.mode === 'create') {
    const game = await deps.games.get(screen.gameId);
    if (!game) return null;
    const [activePlayers, allPlays, allParts] = await Promise.all([
      deps.players.getActive(),
      deps.plays.listAll(),
      deps.participations.getAll(),
    ]);
    return {
      game,
      activePlayers,
      initial: emptyDraft(game.type, new Date()),
      ...computeRecency(allPlays, allParts, game.id),
    };
  }
```

e) Brancher la récence dans la branche **edit** (étendre le `Promise.all` et le `return`) :

```ts
  const [parts, allPlayers, activePlayers, allPlays, allParts] =
    await Promise.all([
      deps.participations.listByPlay(play.id),
      deps.players.getAll(),
      deps.players.getActive(),
      deps.plays.listAll(),
      deps.participations.getAll(),
    ]);
  const nameById = new Map(allPlayers.map((p) => [p.id, p.name]));

  const initial: PlayDraftState = {
    // … inchangé …
  };
  return {
    game,
    activePlayers,
    initial,
    ...computeRecency(allPlays, allParts, game.id),
  };
```

- [ ] **Step 4: Lancer les tests, vérifier le succès**

Run: `npx vitest run src/features/play-form/playFormData.test.ts`
Expected: PASS (le nouveau test + les 8 existants restent verts).

- [ ] **Step 5: Commit**

```bash
git add src/features/play-form/playFormData.ts src/features/play-form/playFormData.test.ts
git commit -m "feat(play-form): loadPlayForm exposes recent-player ids"
```

---

## Task 5 : ouverture au focus + suggestions dans `PlayForm`

**Files:**
- Modify: `src/features/play-form/PlayForm.tsx` (état, effet clic-dehors, calcul des suggestions, JSX du bloc add-player ≈ lignes 375-388)
- Test: `src/features/play-form/PlayForm.test.tsx`

- [ ] **Step 1: Écrire les tests qui échouent**

Ajouter ce `describe` à `src/features/play-form/PlayForm.test.tsx` (les imports `gameRepository`, `playerRepository`, `playRepository`, `renderForm`, `createScreen` existent déjà dans le fichier) :

```ts
describe('PlayForm — suggestions récentes', () => {
  it('opens this game’s recent players on focus, without typing', async () => {
    const catan = await gameRepository.create({
      name: 'Catan',
      type: 'competitive',
    });
    const risk = await gameRepository.create({
      name: 'Risk',
      type: 'competitive',
    });
    const lea = await playerRepository.create({ name: 'Léa' });
    const tom = await playerRepository.create({ name: 'Tom' });
    const max = await playerRepository.create({ name: 'Max' });
    const zoe = await playerRepository.create({ name: 'Zoé' });
    await playRepository.create({
      gameId: catan.id,
      playedAt: new Date('2026-05-01'),
      participations: [
        { playerId: lea.id, isWinner: true, score: 10 },
        { playerId: tom.id, score: 5 },
        { playerId: max.id, score: 3 },
      ],
    });
    await playRepository.create({
      gameId: risk.id,
      playedAt: new Date('2026-05-02'),
      participations: [{ playerId: zoe.id, isWinner: true, score: 1 }],
    });

    const user = userEvent.setup();
    renderForm(createScreen(catan.id));
    await screen.findByText('Nouvelle partie');

    await user.click(screen.getByLabelText('Ajouter un joueur'));

    expect(
      await screen.findByRole('option', { name: /Léa/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Tom/ })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Max/ })).toBeInTheDocument();
    // 3 recents for this game fill the cap → Zoé (other game) is not offered.
    expect(
      screen.queryByRole('option', { name: /Zoé/ }),
    ).not.toBeInTheDocument();
  });

  it('falls back to alphabetical active players (capped) with no history', async () => {
    const catan = await gameRepository.create({
      name: 'Catan',
      type: 'competitive',
    });
    await playerRepository.create({ name: 'Zoé' });
    await playerRepository.create({ name: 'Ana' });
    await playerRepository.create({ name: 'Max' });
    await playerRepository.create({ name: 'Bob' });

    const user = userEvent.setup();
    renderForm(createScreen(catan.id));
    await screen.findByText('Nouvelle partie');

    await user.click(screen.getByLabelText('Ajouter un joueur'));

    expect(
      await screen.findByRole('option', { name: /Ana/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Bob/ })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Max/ })).toBeInTheDocument();
    // Zoé is alphabetically last → beyond the 3-suggestion cap.
    expect(
      screen.queryByRole('option', { name: /Zoé/ }),
    ).not.toBeInTheDocument();
    expect(screen.getAllByRole('option')).toHaveLength(3);
  });

  it('lets you pick recent players one after another without typing', async () => {
    const catan = await gameRepository.create({
      name: 'Catan',
      type: 'competitive',
    });
    const lea = await playerRepository.create({ name: 'Léa' });
    const tom = await playerRepository.create({ name: 'Tom' });
    await playRepository.create({
      gameId: catan.id,
      playedAt: new Date('2026-05-01'),
      participations: [
        { playerId: lea.id, isWinner: true, score: 10 },
        { playerId: tom.id, score: 5 },
      ],
    });

    const user = userEvent.setup();
    renderForm(createScreen(catan.id));
    await screen.findByText('Nouvelle partie');

    await user.click(screen.getByLabelText('Ajouter un joueur'));
    await user.click(await screen.findByRole('option', { name: /Léa/ }));
    // Léa is now a participant; popover stays open with Tom still offered.
    expect(screen.getByLabelText('Score de Léa')).toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: /Tom/ }));
    expect(screen.getByLabelText('Score de Tom')).toBeInTheDocument();
    // Nothing left to suggest → popover gone.
    expect(screen.queryByRole('option')).not.toBeInTheDocument();
  });

  it('closes the suggestions when clicking outside the field', async () => {
    const catan = await gameRepository.create({
      name: 'Catan',
      type: 'competitive',
    });
    await playerRepository.create({ name: 'Léa' });

    const user = userEvent.setup();
    renderForm(createScreen(catan.id));
    await screen.findByText('Nouvelle partie');

    await user.click(screen.getByLabelText('Ajouter un joueur'));
    expect(
      await screen.findByRole('option', { name: /Léa/ }),
    ).toBeInTheDocument();

    await user.click(screen.getByText('Nouvelle partie')); // outside the field
    expect(
      screen.queryByRole('option', { name: /Léa/ }),
    ).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Lancer les tests, vérifier l'échec**

Run: `npx vitest run src/features/play-form/PlayForm.test.tsx -t "suggestions récentes"`
Expected: FAIL — au focus, aucune `option` n'apparaît (le popover n'ouvre qu'à la frappe).

- [ ] **Step 3: Implémenter**

Dans `src/features/play-form/PlayForm.tsx` :

a) Importer le helper (à côté des imports `./playDraft` / `./playFormData`) :

```ts
import { buildRecentSuggestions } from './recentSuggestions';
```

b) Ajouter l'état + la ref, près des autres `useState` (≈ lignes 88-92) :

```ts
  const [playerSuggestOpen, setPlayerSuggestOpen] = useState(false);
  const addPlayerRef = useRef<HTMLDivElement>(null);
```

c) Ajouter l'effet de fermeture (clic-dehors + Échap). Le placer après l'effet `registerBackGuard` (≈ ligne 128) :

```ts
  // Close the player suggestions on an outside pointer-down or Escape. Driven by
  // state (not blur) to avoid the blur/click race and mobile keyboard flicker.
  useEffect(() => {
    if (!playerSuggestOpen) return;
    function onPointerDown(e: PointerEvent) {
      if (
        addPlayerRef.current &&
        !addPlayerRef.current.contains(e.target as Node)
      ) {
        setPlayerSuggestOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setPlayerSuggestOpen(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [playerSuggestOpen]);
```

d) Calculer la liste affichée. Juste après la définition de `canCreate` (≈ ligne 185), ajouter :

```ts
  const recentSuggestions = buildRecentSuggestions({
    gameRecentPlayerIds: loaded.gameRecentPlayerIds,
    globalRecentPlayerIds: loaded.globalRecentPlayerIds,
    activePlayers: loaded.activePlayers,
    addedIds,
  });
  const suggestions = trimmedQuery ? candidates : recentSuggestions;
```

e) Remplacer le bloc JSX du champ (≈ lignes 375-388) :

```tsx
          <div className={styles.addPlayer} ref={addPlayerRef}>
            <AddPlayerField
              value={query}
              onFocus={() => setPlayerSuggestOpen(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setPlayerSuggestOpen(true);
              }}
            />
            {playerSuggestOpen && (suggestions.length > 0 || canCreate) ? (
              <Autocomplete
                query={query}
                players={suggestions}
                onSelect={addExisting}
                onCreate={canCreate ? addNew : undefined}
              />
            ) : null}
          </div>
```

(En frappe, `suggestions === candidates` et `Autocomplete` filtre par `query` → comportement actuel inchangé. Champ vide → `recentSuggestions` (≤3), sans ligne « Créer » car `canCreate` exige une saisie.)

- [ ] **Step 4: Lancer les tests, vérifier le succès**

Run: `npx vitest run src/features/play-form/PlayForm.test.tsx`
Expected: PASS (les 4 nouveaux tests + tous les tests existants du fichier).

- [ ] **Step 5: Commit**

```bash
git add src/features/play-form/PlayForm.tsx src/features/play-form/PlayForm.test.tsx
git commit -m "feat(play-form): open recent-player suggestions on focus"
```

---

## Task 6 : recette globale (tests, lint, vérif manuelle)

**Files:** aucun fichier de prod modifié (sauf correctifs éventuels révélés par la recette).

- [ ] **Step 1: Suite unitaire complète**

Run: `npm test`
Expected: PASS — toute la suite verte (domaine, repos, play-form).

- [ ] **Step 2: Lint + format + types**

Run: `npm run lint`
Expected: 0 erreur ESLint, Prettier OK. (Le build `tsc -b` via `npm run build` valide aussi les types ; lancer `npm run build` si un doute TS subsiste.)

- [ ] **Step 3: Vérification manuelle dans l'app**

Lancer le serveur de dev, ouvrir une fiche jeu ayant un historique, « Ajouter une partie », puis **cliquer dans le champ « Ajouter un joueur » sans taper** :
- le popover s'ouvre avec ≤3 joueurs récents de ce jeu ;
- en sélectionner un l'ajoute et le retire des suggestions (popover toujours exploitable) ;
- cliquer ailleurs / Échap ferme le popover ;
- taper un nom rétablit la recherche complète + la ligne « Créer ».

(Outils preview : `preview_start`, focus via `preview_click` sur le champ, `preview_snapshot` pour les options, `preview_screenshot` pour la preuve.)

- [ ] **Step 4: Mettre à jour MEMORY (build progress) si pertinent**

Si le journal de build (`memory/build-progress.md`) suit les fonctionnalités livrées, y noter la livraison de cette amélioration.

- [ ] **Step 5: Finaliser la branche**

Utiliser le skill `superpowers:finishing-a-development-branch` pour choisir merge / PR / cleanup.

---

## Auto-revue (couverture spec)

- **Ouverture au focus** → Task 5 (état `playerSuggestOpen`, `onFocus`). ✓
- **≤3 suggestions** → Task 3 (`limit = 3`) + Task 5 (`suggestions`). ✓
- **Récence ce jeu → tous jeux → alphabétique** → Task 2 (`computeRecency`) + Task 3 (ordre des tiers). ✓
- **Repli alphabétique sans historique** → Task 3 (tier alphabétique) + test Task 5. ✓
- **Fermeture clic-dehors / Échap** → Task 5 (effet `useEffect`). ✓
- **Sélection enchaînée, popover persistant** → Task 5 (pas de fermeture à la sélection) + test. ✓
- **Frappe = comportement actuel + « Créer »** → Task 5 (`trimmedQuery ? candidates`). ✓
- **Modes create & edit** → Task 4 (récence branchée dans les deux branches). ✓
- **Archivés exclus** → Task 3 (intersection `activePlayers`) + test. ✓
- **Impact bas, +1 méthode repo** → Task 1 (`listAll`), 2 lectures en masse Task 4. ✓
- **Cohérence des types** : `GameRecency`/`RecentSuggestionsInput`/`AutocompletePlayer` définis en Task 2-3, consommés en Task 4-5 ; `gameRecentPlayerIds`/`globalRecentPlayerIds` nommés identiquement partout. ✓
- **Aucun placeholder** : tout le code est fourni en clair. ✓
