/**
 * View-model of the backup screen: turns a `BackupStatus` into the exact copy
 * of each of the five states (spec §4.2), plus the Collection reminder copy
 * and the header icon's accessible label. Pure — no React, no I/O.
 */
import { plural } from '@/ui';
import type { BackupStatus } from './backupData';
import { formatBackupDate, formatRelativeDay } from './backupDates';

export interface BackupScreenView {
  headline: string;
  subline: string;
  chip: { tone: 'coral' | 'teal'; label: string } | null;
  /** The main button is shown disabled: there is nothing to put to safety. */
  ctaDormant: boolean;
  footer: string;
}

const NOTHING_TO_SHELTER = 'Rien à mettre à l’abri pour l’instant';
const GAMES_AND_PLAYERS_ONLY =
  'Tes jeux et joueurs ne vivent que sur ce téléphone';

function unsavedLabel(count: number): string {
  return `${count} ${plural(count, 'partie pas', 'parties pas')} encore à l’abri`;
}

function livesOnPhone(count: number): string {
  return `${count} ${plural(count, 'partie ne vit', 'parties ne vivent')} que sur ce téléphone`;
}

function addedSince(count: number): string {
  return `${count} ${plural(count, 'partie ajoutée', 'parties ajoutées')} depuis`;
}

function footerOf(totals: BackupStatus['totals']): string {
  const { games, players, plays } = totals;
  return `Dans l’app aujourd’hui : ${games} ${plural(games, 'jeu', 'jeux')} · ${players} ${plural(players, 'joueur', 'joueurs')} · ${plays} ${plural(plays, 'partie', 'parties')}`;
}

export function backupScreenState(
  status: BackupStatus,
  now: Date,
): BackupScreenView {
  const { lastBackupAt, unsavedCount, totals } = status;
  const empty =
    totals.games === 0 && totals.players === 0 && totals.plays === 0;
  const headline = lastBackupAt
    ? formatRelativeDay(lastBackupAt, now)
    : 'Jamais';
  const footer = footerOf(totals);

  if (empty) {
    return {
      headline,
      subline: NOTHING_TO_SHELTER,
      chip: null,
      ctaDormant: true,
      footer,
    };
  }

  if (lastBackupAt === null) {
    return unsavedCount === 0
      ? {
          headline,
          subline: GAMES_AND_PLAYERS_ONLY,
          chip: { tone: 'coral', label: 'Pas encore à l’abri' },
          ctaDormant: false,
          footer,
        }
      : {
          headline,
          subline: livesOnPhone(unsavedCount),
          chip: { tone: 'coral', label: unsavedLabel(unsavedCount) },
          ctaDormant: false,
          footer,
        };
  }

  const date = formatBackupDate(lastBackupAt, now);
  return unsavedCount === 0
    ? {
        headline,
        subline: `${date} · rien d’ajouté depuis`,
        chip: { tone: 'teal', label: 'Tout est à l’abri' },
        ctaDormant: false,
        footer,
      }
    : {
        headline,
        subline: `${date} · ${addedSince(unsavedCount)}`,
        chip: { tone: 'coral', label: unsavedLabel(unsavedCount) },
        ctaDormant: false,
        footer,
      };
}

/** Title and sub-line of the reminder block on the Collection screen. */
export function reminderCopy(
  status: Pick<BackupStatus, 'lastBackupAt' | 'unsavedCount'>,
  now: Date,
): { title: string; subline: string } {
  const { lastBackupAt, unsavedCount } = status;
  if (lastBackupAt === null) {
    return {
      title: 'Aucune sauvegarde pour l’instant',
      subline: `${unsavedCount === 0 ? GAMES_AND_PLAYERS_ONLY : livesOnPhone(unsavedCount)}.`,
    };
  }
  const relative = formatRelativeDay(lastBackupAt, now);
  return {
    title: `Dernière sauvegarde ${relative.charAt(0).toLowerCase()}${relative.slice(1)}`,
    subline: `${unsavedCount === 0 ? 'rien d’ajouté depuis' : addedSince(unsavedCount)}.`,
  };
}

/** Accessible name of the header backup button; the count rides with the dot. */
export function headerIconLabel(unsavedCount: number, dot: boolean): string {
  return dot
    ? `Sauvegarde — ${unsavedCount} ${plural(unsavedCount, 'partie pas', 'parties pas')} encore à l’abri`
    : 'Sauvegarde';
}
