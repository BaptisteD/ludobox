import { describe, expect, it } from 'vitest';
import {
  DAY_MS,
  addDays,
  backupReminder,
  countUnsavedPlays,
} from './backupReminder';
import type { Play } from './types';

const now = new Date('2026-10-29T12:00:00Z');
const daysAgo = (d: number) => new Date(now.getTime() - d * DAY_MS);

const play = (createdAt: Date): Pick<Play, 'createdAt'> => ({ createdAt });

describe('countUnsavedPlays', () => {
  it('counts every play when never backed up', () => {
    const plays = [play(daysAgo(3)), play(daysAgo(2)), play(daysAgo(1))];
    expect(countUnsavedPlays(plays, null)).toBe(3);
  });

  it('counts only plays created strictly after the last backup', () => {
    const lastBackupAt = daysAgo(2);
    const plays = [
      play(daysAgo(5)),
      play(lastBackupAt),
      play(daysAgo(1)),
      play(now),
    ];
    expect(countUnsavedPlays(plays, lastBackupAt)).toBe(2);
  });
});

describe('backupReminder', () => {
  const base = { snoozedUntil: null, now };

  it.each([
    ['never, N≥1', { lastBackupAt: null, unsavedCount: 1 }, true],
    ['never, N=0', { lastBackupAt: null, unsavedCount: 0 }, false],
    ['13 days, N≥1', { lastBackupAt: daysAgo(13), unsavedCount: 5 }, false],
    ['exactly 14 days', { lastBackupAt: daysAgo(14), unsavedCount: 5 }, false],
    ['15 days, N≥1', { lastBackupAt: daysAgo(15), unsavedCount: 5 }, true],
    ['15 days, N=0', { lastBackupAt: daysAgo(15), unsavedCount: 0 }, false],
  ])('%s → dot %s', (_, input, expected) => {
    expect(backupReminder({ ...base, ...input })).toEqual({
      dot: expected,
      callout: expected,
    });
  });

  it('snoozed: dot stays, callout hides, until the snooze passes', () => {
    const active = { ...base, lastBackupAt: null, unsavedCount: 3 };
    expect(
      backupReminder({ ...active, snoozedUntil: addDays(now, 7) }),
    ).toEqual({ dot: true, callout: false });
    expect(
      backupReminder({ ...active, snoozedUntil: new Date(now.getTime() - 1) }),
    ).toEqual({ dot: true, callout: true });
  });

  it('a snooze ending exactly now no longer hides the callout', () => {
    const active = { ...base, lastBackupAt: null, unsavedCount: 3 };
    expect(backupReminder({ ...active, snoozedUntil: now })).toEqual({
      dot: true,
      callout: true,
    });
  });

  it('a snooze never shows anything when the base rule is false', () => {
    const snoozed = {
      ...base,
      lastBackupAt: null,
      unsavedCount: 0,
      snoozedUntil: addDays(now, 7),
    };
    expect(backupReminder(snoozed)).toEqual({ dot: false, callout: false });
  });
});

describe('addDays', () => {
  it('adds whole days', () => {
    expect(addDays(now, 7)).toEqual(new Date('2026-11-05T12:00:00Z'));
  });
});
