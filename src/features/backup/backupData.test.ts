import { describe, expect, it } from 'vitest';
import type { Game, Play, Player } from '@/domain/types';
import { loadBackupStatus, type BackupStatusDeps } from './backupData';

const game = (id: string): Game => ({
  id,
  name: id,
  type: 'competitive',
});
const player = (id: string, status: Player['status'] = 'active'): Player => ({
  id,
  name: id,
  status,
});
const play = (createdAt: Date): Play => ({ createdAt }) as Play;

function deps(over: {
  games?: Game[];
  players?: Player[];
  plays?: Play[];
  lastBackupAt?: Date | null;
  snoozedUntil?: Date | null;
}): BackupStatusDeps {
  return {
    games: { getAll: async () => over.games ?? [] },
    players: { getAll: async () => over.players ?? [] },
    plays: { listAll: async () => over.plays ?? [] },
    backup: {
      getLastBackupAt: async () => over.lastBackupAt ?? null,
      getReminderSnoozedUntil: async () => over.snoozedUntil ?? null,
    },
  };
}

describe('loadBackupStatus', () => {
  it('counts games, all players (archived included) and plays, and N against the last backup', async () => {
    const lastBackupAt = new Date(2026, 9, 15);
    const snoozedUntil = new Date(2026, 10, 5);
    const status = await loadBackupStatus(
      deps({
        games: [game('a'), game('b')],
        players: [player('p1'), player('p2'), player('p3', 'archived')],
        plays: [
          play(new Date(2026, 8, 1)),
          play(new Date(2026, 9, 20)),
          play(new Date(2026, 9, 28)),
        ],
        lastBackupAt,
        snoozedUntil,
      }),
    );
    expect(status).toEqual({
      lastBackupAt,
      snoozedUntil,
      unsavedCount: 2,
      totals: { games: 2, players: 3, plays: 3 },
    });
  });

  it('never backed up: every play is unsaved, dates are null', async () => {
    const status = await loadBackupStatus(
      deps({
        games: [game('a')],
        plays: [play(new Date(2026, 8, 1)), play(new Date(2026, 9, 20))],
      }),
    );
    expect(status).toEqual({
      lastBackupAt: null,
      snoozedUntil: null,
      unsavedCount: 2,
      totals: { games: 1, players: 0, plays: 2 },
    });
  });
});
