/**
 * Read model for the backup screen and the Collection reminder. Everything is
 * computed at read time from the tables (the project invariant: counters are
 * never stored) — including the plays not yet covered by a backup.
 */
import { backupRepository } from '@/db/backupRepository';
import { gameRepository } from '@/db/gameRepository';
import { playRepository } from '@/db/playRepository';
import { playerRepository } from '@/db/playerRepository';
import { countUnsavedPlays } from '@/domain/backupReminder';

export interface BackupTotals {
  games: number;
  players: number;
  plays: number;
}

export interface BackupStatus {
  lastBackupAt: Date | null;
  snoozedUntil: Date | null;
  /** Plays created after the last backup (all plays if never backed up). */
  unsavedCount: number;
  totals: BackupTotals;
}

export interface BackupStatusDeps {
  games: Pick<typeof gameRepository, 'getAll'>;
  /** Every player, archived included: they all travel in the backup file. */
  players: Pick<typeof playerRepository, 'getAll'>;
  plays: Pick<typeof playRepository, 'listAll'>;
  backup: Pick<
    typeof backupRepository,
    'getLastBackupAt' | 'getReminderSnoozedUntil'
  >;
}

const defaultDeps: BackupStatusDeps = {
  games: gameRepository,
  players: playerRepository,
  plays: playRepository,
  backup: backupRepository,
};

export async function loadBackupStatus(
  deps: BackupStatusDeps = defaultDeps,
): Promise<BackupStatus> {
  const [games, players, plays, lastBackupAt, snoozedUntil] = await Promise.all(
    [
      deps.games.getAll(),
      deps.players.getAll(),
      deps.plays.listAll(),
      deps.backup.getLastBackupAt(),
      deps.backup.getReminderSnoozedUntil(),
    ],
  );
  return {
    lastBackupAt,
    snoozedUntil,
    unsavedCount: countUnsavedPlays(plays, lastBackupAt),
    totals: {
      games: games.length,
      players: players.length,
      plays: plays.length,
    },
  };
}
