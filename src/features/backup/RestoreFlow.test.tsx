import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  serializeBackup,
  type Backup,
  type BackupSnapshot,
} from '@/domain/backupFile';
import { RESTORE_FAILED_MESSAGE } from './backupMessages';
import { RestoreFlow, type RestoreFlowHandle } from './RestoreFlow';

function makeSnapshot(): BackupSnapshot {
  const games = Array.from({ length: 5 }, (_, i) => ({
    id: `g${i}`,
    name: `Jeu ${i}`,
    type: 'competitive' as const,
  }));
  const players = Array.from({ length: 12 }, (_, i) => ({
    id: `p${i}`,
    name: `Joueur ${i}`,
    status: 'active' as const,
  }));
  const plays = Array.from({ length: 40 }, (_, i) => ({
    id: `pl${i}`,
    gameId: `g${i % 5}`,
    playedAt: new Date(2026, 8, 1 + (i % 20)),
    createdAt: new Date(2026, 8, 1 + (i % 20), 20),
  }));
  const participations = plays.map((play, i) => ({
    id: `pa${i}`,
    playId: play.id,
    playerId: `p${i % 12}`,
    score: null,
    isWinner: true,
  }));
  return { games, players, plays, participations };
}

const valid = serializeBackup(makeSnapshot(), new Date(2026, 8, 25));

const pick = (text: string) =>
  fireEvent.change(screen.getByTestId('restore-file-input'), {
    target: {
      files: [new File([text], 'b.json', { type: 'application/json' })],
    },
  });

function Host({
  onRestored,
  restore,
}: {
  onRestored: () => void;
  restore: (backup: Backup) => Promise<void>;
}) {
  const ref = createRef<RestoreFlowHandle>();
  return (
    <>
      <button type="button" onClick={() => ref.current?.open()}>
        ouvrir
      </button>
      <RestoreFlow ref={ref} onRestored={onRestored} restore={restore} />
    </>
  );
}

function setup(restore: (backup: Backup) => Promise<void> = async () => {}) {
  const onRestored = vi.fn();
  render(<Host onRestored={onRestored} restore={restore} />);
  return { onRestored };
}

describe('RestoreFlow', () => {
  it('an invalid file shows a calm alert and never opens the sheet', async () => {
    setup();
    pick('{"hello":1}');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Ce fichier n’est pas une sauvegarde Ludobox.',
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a newer version and a corrupt file each get their own sentence', async () => {
    setup();
    pick(
      JSON.stringify({
        format: 'ludobox-backup',
        version: 99,
        exportedAt: new Date().toISOString(),
        data: {},
      }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Cette sauvegarde vient d’une version plus récente de Ludobox.',
    );
    pick(
      JSON.stringify({
        format: 'ludobox-backup',
        version: 1,
        exportedAt: new Date().toISOString(),
        data: { games: 'nope' },
      }),
    );
    expect(
      await screen.findByText('Cette sauvegarde est incomplète ou abîmée.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a valid file opens the sheet with the file date, counters and the warning', async () => {
    setup();
    pick(valid);
    const dialog = await screen.findByRole('dialog', {
      name: 'Restaurer cette sauvegarde ?',
    });
    expect(
      within(dialog).getByText('Sauvegarde du 25 septembre 2026'),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('40')).toBeInTheDocument();
    expect(within(dialog).getByText('12')).toBeInTheDocument();
    expect(within(dialog).getByText('Parties')).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        'Tout ce qui est dans l’app aujourd’hui sera remplacé par ce contenu.',
      ),
    ).toBeInTheDocument();
  });

  it('a valid file after an error clears the stale alert', async () => {
    setup();
    pick('{"hello":1}');
    await screen.findByRole('alert');
    pick(valid);
    await screen.findByRole('dialog');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('« Restaurer » writes through `restore` then calls onRestored', async () => {
    const restore = vi.fn(async () => {});
    const { onRestored } = setup(restore);
    pick(valid);
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Restaurer' }),
    );
    await vi.waitFor(() => expect(onRestored).toHaveBeenCalledTimes(1));
    expect(restore).toHaveBeenCalledTimes(1);
    const arg = restore.mock.calls[0] as unknown as [Backup];
    expect(arg[0].data.plays).toHaveLength(40);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('« Annuler » closes the sheet without restoring', async () => {
    const restore = vi.fn(async () => {});
    const { onRestored } = setup(restore);
    pick(valid);
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Annuler' }),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(restore).not.toHaveBeenCalled();
    expect(onRestored).not.toHaveBeenCalled();
  });

  it('a failed write shows RESTORE_FAILED_MESSAGE and keeps the sheet closed', async () => {
    const restore = vi.fn(async () => {
      throw new Error('boom');
    });
    const { onRestored } = setup(restore);
    pick(valid);
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Restaurer' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      RESTORE_FAILED_MESSAGE,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onRestored).not.toHaveBeenCalled();
  });

  it('open() clears the input value before opening the picker, so the same file can be chosen again', async () => {
    // Spy before mounting: React captures the prototype's `value` setter when
    // it first tracks the input, so a later spy would be bypassed.
    const valueSet = vi.spyOn(HTMLInputElement.prototype, 'value', 'set');
    setup();
    const input = screen.getByTestId('restore-file-input') as HTMLInputElement;
    const click = vi.spyOn(input, 'click').mockImplementation(() => {});
    valueSet.mockClear();
    await userEvent.click(screen.getByRole('button', { name: 'ouvrir' }));
    expect(valueSet).toHaveBeenCalledWith('');
    expect(valueSet.mock.invocationCallOrder[0]).toBeLessThan(
      click.mock.invocationCallOrder[0],
    );
    valueSet.mockRestore();
  });

  it('two rapid taps on « Restaurer » restore once', async () => {
    const restore = vi.fn(async () => {});
    const { onRestored } = setup(restore);
    pick(valid);
    const dialog = await screen.findByRole('dialog');
    const button = await within(dialog).findByRole('button', {
      name: 'Restaurer',
    });
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(onRestored).toHaveBeenCalledTimes(1));
    expect(restore).toHaveBeenCalledTimes(1);
  });
});
