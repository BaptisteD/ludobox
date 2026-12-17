import { describe, expect, it } from 'vitest';
import type { BackupStatus } from './backupData';
import {
  backupScreenState,
  headerIconLabel,
  reminderCopy,
} from './backupStatus';

const now = new Date(2026, 9, 29, 12, 0);

function status(over: Partial<BackupStatus> = {}): BackupStatus {
  return {
    lastBackupAt: null,
    snoozedUntil: null,
    unsavedCount: 0,
    totals: { games: 0, players: 0, plays: 0 },
    ...over,
  };
}

describe('backupScreenState', () => {
  it('app vide → Jamais, nothing to shelter, no chip, dormant CTA', () => {
    expect(backupScreenState(status(), now)).toEqual({
      headline: 'Jamais',
      subline: 'Rien à mettre à l’abri pour l’instant',
      chip: null,
      ctaDormant: true,
      footer: 'Dans l’app aujourd’hui : 0 jeu · 0 joueur · 0 partie',
    });
  });

  it('app vide but backed up before → relative headline', () => {
    const view = backupScreenState(
      status({ lastBackupAt: new Date(2026, 8, 25, 10, 0) }),
      now,
    );
    expect(view.headline).toBe('Il y a 34 jours');
    expect(view.subline).toBe('Rien à mettre à l’abri pour l’instant');
    expect(view.chip).toBeNull();
    expect(view.ctaDormant).toBe(true);
  });

  it('never, games/players, 0 play → coral « Pas encore à l’abri »', () => {
    const view = backupScreenState(
      status({ totals: { games: 2, players: 3, plays: 0 } }),
      now,
    );
    expect(view.headline).toBe('Jamais');
    expect(view.subline).toBe(
      'Tes jeux et joueurs ne vivent que sur ce téléphone',
    );
    expect(view.chip).toEqual({ tone: 'coral', label: 'Pas encore à l’abri' });
    expect(view.ctaDormant).toBe(false);
  });

  it('never, N=40 → coral « 40 parties pas encore à l’abri »', () => {
    const view = backupScreenState(
      status({
        unsavedCount: 40,
        totals: { games: 5, players: 12, plays: 40 },
      }),
      now,
    );
    expect(view.subline).toBe('40 parties ne vivent que sur ce téléphone');
    expect(view.chip).toEqual({
      tone: 'coral',
      label: '40 parties pas encore à l’abri',
    });
    expect(view.ctaDormant).toBe(false);
  });

  it('never, N=1 → singular everywhere', () => {
    const view = backupScreenState(
      status({ unsavedCount: 1, totals: { games: 1, players: 1, plays: 1 } }),
      now,
    );
    expect(view.subline).toBe('1 partie ne vit que sur ce téléphone');
    expect(view.chip?.label).toBe('1 partie pas encore à l’abri');
    expect(view.footer).toBe(
      'Dans l’app aujourd’hui : 1 jeu · 1 joueur · 1 partie',
    );
  });

  it('saved 34 days ago, N=12 → « Le 25 septembre · 12 parties ajoutées depuis »', () => {
    const view = backupScreenState(
      status({
        lastBackupAt: new Date(2026, 8, 25, 10, 0),
        unsavedCount: 12,
        totals: { games: 5, players: 12, plays: 40 },
      }),
      now,
    );
    expect(view.headline).toBe('Il y a 34 jours');
    expect(view.subline).toBe('Le 25 septembre · 12 parties ajoutées depuis');
    expect(view.chip).toEqual({
      tone: 'coral',
      label: '12 parties pas encore à l’abri',
    });
    expect(view.ctaDormant).toBe(false);
  });

  it('saved, N=1 → singular « 1 partie ajoutée depuis »', () => {
    const view = backupScreenState(
      status({
        lastBackupAt: new Date(2026, 8, 25, 10, 0),
        unsavedCount: 1,
        totals: { games: 1, players: 1, plays: 2 },
      }),
      now,
    );
    expect(view.subline).toBe('Le 25 septembre · 1 partie ajoutée depuis');
    expect(view.chip?.label).toBe('1 partie pas encore à l’abri');
  });

  it('saved today, N=0 → teal « Tout est à l’abri » with the time', () => {
    const view = backupScreenState(
      status({
        lastBackupAt: new Date(2026, 9, 29, 9, 5),
        totals: { games: 5, players: 12, plays: 40 },
      }),
      now,
    );
    expect(view.headline).toBe('Aujourd’hui');
    expect(view.subline).toBe('Le 29 octobre à 9 h 05 · rien d’ajouté depuis');
    expect(view.chip).toEqual({ tone: 'teal', label: 'Tout est à l’abri' });
    expect(view.ctaDormant).toBe(false);
  });

  it('footer agrees: 5 jeux · 12 joueurs · 40 parties', () => {
    const view = backupScreenState(
      status({ totals: { games: 5, players: 12, plays: 40 } }),
      now,
    );
    expect(view.footer).toBe(
      'Dans l’app aujourd’hui : 5 jeux · 12 joueurs · 40 parties',
    );
  });
});

describe('reminderCopy', () => {
  it('never → « Aucune sauvegarde pour l’instant »', () => {
    expect(reminderCopy({ lastBackupAt: null, unsavedCount: 40 }, now)).toEqual(
      {
        title: 'Aucune sauvegarde pour l’instant',
        subline: '40 parties ne vivent que sur ce téléphone.',
      },
    );
  });

  it('never, 1 play → singular', () => {
    expect(
      reminderCopy({ lastBackupAt: null, unsavedCount: 1 }, now).subline,
    ).toBe('1 partie ne vit que sur ce téléphone.');
  });

  it('never, 0 play → games and players only', () => {
    expect(
      reminderCopy({ lastBackupAt: null, unsavedCount: 0 }, now).subline,
    ).toBe('Tes jeux et joueurs ne vivent que sur ce téléphone.');
  });

  it('saved → « Dernière sauvegarde il y a 34 jours »', () => {
    expect(
      reminderCopy(
        { lastBackupAt: new Date(2026, 8, 25, 10, 0), unsavedCount: 12 },
        now,
      ),
    ).toEqual({
      title: 'Dernière sauvegarde il y a 34 jours',
      subline: '12 parties ajoutées depuis.',
    });
  });

  it('saved yesterday → lower-cased « hier »', () => {
    const copy = reminderCopy(
      { lastBackupAt: new Date(2026, 9, 28, 10, 0), unsavedCount: 1 },
      now,
    );
    expect(copy.title).toBe('Dernière sauvegarde hier');
    expect(copy.subline).toBe('1 partie ajoutée depuis.');
  });
});

describe('headerIconLabel', () => {
  it('adds the count only when the dot shows', () => {
    expect(headerIconLabel(12, true)).toBe(
      'Sauvegarde — 12 parties pas encore à l’abri',
    );
    expect(headerIconLabel(1, true)).toBe(
      'Sauvegarde — 1 partie pas encore à l’abri',
    );
    expect(headerIconLabel(12, false)).toBe('Sauvegarde');
  });
});
