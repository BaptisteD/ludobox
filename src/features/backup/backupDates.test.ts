import { describe, expect, it } from 'vitest';
import {
  backupFileName,
  calendarDaysBetween,
  formatBackupDate,
  formatBackupFileDate,
  formatRelativeDay,
} from './backupDates';

const now = new Date(2026, 9, 29, 12, 0);

describe('calendarDaysBetween', () => {
  it('counts local calendar days, not 24-hour windows', () => {
    expect(
      calendarDaysBetween(
        new Date(2026, 9, 28, 23, 59),
        new Date(2026, 9, 29, 0, 1),
      ),
    ).toBe(1);
    expect(
      calendarDaysBetween(
        new Date(2026, 9, 29, 0, 1),
        new Date(2026, 9, 29, 23, 59),
      ),
    ).toBe(0);
  });

  it('is negative when `to` is before `from`', () => {
    expect(calendarDaysBetween(new Date(2026, 9, 30), now)).toBe(-1);
  });

  it('stays an integer across the daylight-saving change', () => {
    expect(
      calendarDaysBetween(new Date(2026, 2, 28, 12), new Date(2026, 2, 30, 12)),
    ).toBe(2);
  });
});

describe('formatRelativeDay', () => {
  it.each([
    [new Date(2026, 9, 29, 8, 0), 'Aujourd’hui'],
    [new Date(2026, 9, 28, 23, 50), 'Hier'],
    [new Date(2026, 8, 25, 12, 0), 'Il y a 34 jours'],
    [new Date(2026, 9, 30, 9, 0), 'Aujourd’hui'],
  ])('formatRelativeDay(%s) → %s', (date, expected) => {
    expect(formatRelativeDay(date, now)).toBe(expected);
  });

  it('uses calendar days: 23:59 seen at 00:01 is « Hier »', () => {
    expect(
      formatRelativeDay(
        new Date(2026, 9, 28, 23, 59),
        new Date(2026, 9, 29, 0, 1),
      ),
    ).toBe('Hier');
  });

  it('keeps « Aujourd’hui » after 23 hours within the same calendar day', () => {
    expect(
      formatRelativeDay(
        new Date(2026, 9, 29, 0, 0),
        new Date(2026, 9, 29, 23, 0),
      ),
    ).toBe('Aujourd’hui');
  });

  it('never shows a negative count for a far-future date', () => {
    expect(formatRelativeDay(new Date(2027, 0, 15), now)).toBe('Aujourd’hui');
  });
});

describe('formatBackupDate', () => {
  it('same day shows the time, same year omits it, other year adds it', () => {
    expect(formatBackupDate(new Date(2026, 9, 29, 21, 14), now)).toBe(
      'Le 29 octobre à 21 h 14',
    );
    expect(formatBackupDate(new Date(2026, 9, 29, 9, 5), now)).toBe(
      'Le 29 octobre à 9 h 05',
    );
    expect(formatBackupDate(new Date(2026, 8, 25), now)).toBe(
      'Le 25 septembre',
    );
    expect(formatBackupDate(new Date(2025, 11, 31), now)).toBe(
      'Le 31 décembre 2025',
    );
  });
});

describe('formatBackupFileDate', () => {
  it('always carries the year', () => {
    expect(formatBackupFileDate(new Date(2026, 8, 25))).toBe(
      '25 septembre 2026',
    );
  });
});

describe('backupFileName', () => {
  it('uses the local date', () => {
    expect(backupFileName(new Date(2026, 9, 30, 0, 30))).toBe(
      'ludobox-sauvegarde-2026-10-30.json',
    );
  });

  it('zero-pads month and day', () => {
    expect(backupFileName(new Date(2026, 0, 5, 23, 45))).toBe(
      'ludobox-sauvegarde-2026-01-05.json',
    );
  });
});
