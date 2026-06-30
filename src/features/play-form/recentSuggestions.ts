/**
 * Pure helpers deriving the "recent players" suggestions for the play form.
 * Nothing is stored (project invariant) — both functions recompute from inputs.
 */
import type { Participation, Play, Player } from '@/domain/types';
import { sortPlaysForHistory } from '@/domain/stats';
import { avatarColorForName, type AutocompletePlayer } from '@/ui';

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
 * here — the UI helper intersects with the active roster. Within a single
 * play, the relative order of that play's players follows the input
 * `participations` order — no intra-play ordering is imposed.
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
    if (seen.has(id)) continue;
    // Mark added players seen too, so a later tier never reconsiders them.
    if (addedIds.has(id)) {
      seen.add(id);
      continue;
    }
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
