const DAY_MS = 86_400_000;

/** Built once and reused — constructing an Intl formatter per call is wasteful. */
const dayMonthFr = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
});
const dayMonthYearFr = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/**
 * Local calendar days from `from` to `to` (`to − from`); ≤ 0 when `to` is the
 * same day or earlier. Rounded because a daylight-saving day is 23 h or 25 h.
 */
export function calendarDaysBetween(from: Date, to: Date): number {
  return Math.round(
    (startOfDay(to).getTime() - startOfDay(from).getTime()) / DAY_MS,
  );
}

/**
 * « Aujourd’hui » | « Hier » | « Il y a N jours ». A date in the future (clock
 * skew, file from another device) counts as today — never a negative number.
 */
export function formatRelativeDay(date: Date, now: Date): string {
  const days = calendarDaysBetween(date, now);
  if (days <= 0) return 'Aujourd’hui';
  if (days === 1) return 'Hier';
  return `Il y a ${days} jours`;
}

/**
 * « Le 29 octobre à 21 h 14 » (same day), « Le 25 septembre » (same year),
 * « Le 25 septembre 2025 » (other year).
 */
export function formatBackupDate(date: Date, now: Date): string {
  if (calendarDaysBetween(date, now) === 0) {
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `Le ${dayMonthFr.format(date)} à ${date.getHours()} h ${minutes}`;
  }
  const formatter =
    date.getFullYear() === now.getFullYear() ? dayMonthFr : dayMonthYearFr;
  return `Le ${formatter.format(date)}`;
}

/** « 25 septembre 2026 » — the year is always shown. */
export function formatBackupFileDate(date: Date): string {
  return dayMonthYearFr.format(date);
}

/** « ludobox-sauvegarde-2026-10-29.json », from the LOCAL date (not UTC). */
export function backupFileName(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `ludobox-sauvegarde-${date.getFullYear()}-${month}-${day}.json`;
}
