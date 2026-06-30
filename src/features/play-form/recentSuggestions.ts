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
