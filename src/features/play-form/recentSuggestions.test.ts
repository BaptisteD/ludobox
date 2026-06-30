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

  it('returns empty lists for empty inputs', () => {
    expect(computeRecency([], [], 'any')).toEqual({
      gameRecentPlayerIds: [],
      globalRecentPlayerIds: [],
    });
  });
});
