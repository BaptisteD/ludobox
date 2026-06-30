import { describe, expect, it } from 'vitest';
import type { Participation, Play, Player } from '@/domain/types';
import { buildRecentSuggestions, computeRecency } from './recentSuggestions';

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

  it('returns nothing when the limit is 0', () => {
    const out = buildRecentSuggestions({
      gameRecentPlayerIds: ['lea'],
      globalRecentPlayerIds: [],
      activePlayers: active,
      addedIds: new Set(),
      limit: 0,
    });
    expect(out).toEqual([]);
  });
});
