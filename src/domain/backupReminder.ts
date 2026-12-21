/**
 * Backup reminder rules: when the app should nudge the user to save their
 * data, and how many plays are still uncovered by a backup.
 *
 * Pure and framework-free: dates and counts in, booleans out. Counters are
 * computed at read time from the plays, never stored.
 */
import type { Play } from './types';

export const REMINDER_AFTER_DAYS = 14;
export const SNOOZE_DAYS = 7;
export const DAY_MS = 86_400_000;

export interface ReminderInput {
  lastBackupAt: Date | null;
  unsavedCount: number;
  snoozedUntil: Date | null;
  now: Date;
}

/** Number of plays created after the last backup (all plays if never backed up). */
export function countUnsavedPlays(
  plays: Pick<Play, 'createdAt'>[],
  lastBackupAt: Date | null,
): number {
  if (lastBackupAt === null) return plays.length;
  return plays.filter((p) => p.createdAt.getTime() > lastBackupAt.getTime())
    .length;
}

/**
 * `dot` flags the backup icon; `callout` is the reminder on the Collection
 * screen. A snooze hides the callout only, never the dot.
 */
export function backupReminder(input: ReminderInput): {
  dot: boolean;
  callout: boolean;
} {
  const { lastBackupAt, unsavedCount, snoozedUntil, now } = input;
  const dot =
    unsavedCount >= 1 &&
    (lastBackupAt === null ||
      now.getTime() - lastBackupAt.getTime() > REMINDER_AFTER_DAYS * DAY_MS);
  const snoozed =
    snoozedUntil !== null && snoozedUntil.getTime() > now.getTime();
  return { dot, callout: dot && !snoozed };
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}
