/**
 * Backup persistence: reads the whole journal as a snapshot, replaces it
 * atomically from a parsed backup, and stores the two backup settings
 * (last backup date, reminder snooze) in the `settings` table. Settings are
 * never part of a snapshot.
 */
import { db as defaultDb, LudoboxDB } from './db';
import type { Backup, BackupSnapshot } from '@/domain/backupFile';

const LAST_BACKUP_AT = 'lastBackupAt';
const SNOOZED_UNTIL = 'reminderSnoozedUntil';

export function createBackupRepository(db: LudoboxDB = defaultDb) {
  async function readDate(key: string): Promise<Date | null> {
    const setting = await db.settings.get(key);
    return setting?.value ? new Date(setting.value) : null;
  }

  /** The four data tables as they are, archived players included. */
  async function readAll(): Promise<BackupSnapshot> {
    return db.transaction(
      'r',
      db.games,
      db.players,
      db.plays,
      db.participations,
      async () => {
        const [games, players, plays, participations] = await Promise.all([
          db.games.toArray(),
          db.players.toArray(),
          db.plays.toArray(),
          db.participations.toArray(),
        ]);
        return { games, players, plays, participations };
      },
    );
  }

  /**
   * Replaces the whole journal in a single transaction: if anything fails,
   * nothing is modified. The restored file is, by definition, the backup.
   */
  function restoreAll({ exportedAt, data }: Backup): Promise<void> {
    return db.transaction(
      'rw',
      db.games,
      db.players,
      db.plays,
      db.participations,
      db.settings,
      async () => {
        await Promise.all([
          db.games.clear(),
          db.players.clear(),
          db.plays.clear(),
          db.participations.clear(),
        ]);
        await db.games.bulkAdd(data.games);
        await db.players.bulkAdd(data.players);
        await db.plays.bulkAdd(data.plays);
        await db.participations.bulkAdd(data.participations);
        await db.settings.put({
          key: LAST_BACKUP_AT,
          value: exportedAt.toISOString(),
        });
        await db.settings.delete(SNOOZED_UNTIL);
      },
    );
  }

  function getLastBackupAt(): Promise<Date | null> {
    return readDate(LAST_BACKUP_AT);
  }

  /** Records a backup and drops any pending reminder snooze. */
  function markBackedUp(at: Date): Promise<void> {
    return db.transaction('rw', db.settings, async () => {
      await db.settings.put({ key: LAST_BACKUP_AT, value: at.toISOString() });
      await db.settings.delete(SNOOZED_UNTIL);
    });
  }

  function getReminderSnoozedUntil(): Promise<Date | null> {
    return readDate(SNOOZED_UNTIL);
  }

  async function snoozeReminder(until: Date): Promise<void> {
    await db.settings.put({ key: SNOOZED_UNTIL, value: until.toISOString() });
  }

  return {
    readAll,
    restoreAll,
    getLastBackupAt,
    markBackedUp,
    getReminderSnoozedUntil,
    snoozeReminder,
  };
}

export const backupRepository = createBackupRepository();
