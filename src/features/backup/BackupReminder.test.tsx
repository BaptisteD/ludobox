import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BackupReminder } from './BackupReminder';

describe('BackupReminder', () => {
  it('never backed up: title, subline and the SAUVEGARDER action in one main button', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    render(
      <BackupReminder
        lastBackupAt={null}
        unsavedCount={40}
        onOpen={onOpen}
        onSnooze={() => {}}
      />,
    );
    const main = screen.getByRole('button', {
      name: /Aucune sauvegarde pour l’instant/,
    });
    expect(main).toHaveTextContent(
      '40 parties ne vivent que sur ce téléphone.',
    );
    expect(main).toHaveTextContent('Sauvegarder');
    await user.click(main);
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it('backed up 34 days ago: « Dernière sauvegarde il y a 34 jours » / « 12 parties ajoutées depuis. »', () => {
    render(
      <BackupReminder
        lastBackupAt={new Date(2026, 8, 30, 12, 0, 0)}
        unsavedCount={12}
        now={new Date(2026, 10, 3, 12, 0, 0)}
        onOpen={() => {}}
        onSnooze={() => {}}
      />,
    );
    const main = screen.getByRole('button', {
      name: /Dernière sauvegarde il y a 34 jours/,
    });
    expect(main).toHaveTextContent('12 parties ajoutées depuis.');
  });

  it('the cross is a 2nd button labelled « Me le rappeler plus tard » and calls onSnooze only', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    const onSnooze = vi.fn();
    render(
      <BackupReminder
        lastBackupAt={null}
        unsavedCount={3}
        onOpen={onOpen}
        onSnooze={onSnooze}
      />,
    );
    const cross = screen.getByRole('button', {
      name: 'Me le rappeler plus tard',
    });
    const main = screen.getByRole('button', { name: /Aucune sauvegarde/ });
    expect(cross).not.toBe(main);
    await user.click(cross);
    expect(onSnooze).toHaveBeenCalledOnce();
    expect(onOpen).not.toHaveBeenCalled();
  });
});
