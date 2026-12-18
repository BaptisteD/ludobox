import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  NavigationContext,
  type NavigationApi,
} from '@/app/navigation/NavigationContext';
import { initialNavState } from '@/app/navigation/navReducer';
import { backupRepository } from '@/db/backupRepository';
import { db } from '@/db/db';
import { gameRepository } from '@/db/gameRepository';
import { playRepository } from '@/db/playRepository';
import { playerRepository } from '@/db/playerRepository';
import { serializeBackup } from '@/domain/backupFile';
import {
  BACKUP_DELIVERY_FAILED_MESSAGE,
  BACKUP_LOAD_FAILED_MESSAGE,
  BACKUP_MARK_FAILED_MESSAGE,
} from './backupMessages';
import { backupFileName } from './backupDates';
import { BackupScreen } from './BackupScreen';
import type { BackupTransport } from './backupTransport';

beforeEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(db.tables.map((t) => t.clear()));
});
afterEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

function makeNav(): NavigationApi {
  return {
    state: initialNavState,
    push: vi.fn(),
    pop: vi.fn(),
    selectTab: vi.fn(),
    resetToRoot: vi.fn(),
    registerBackGuard: vi.fn(() => () => {}),
  };
}

function makeTransport(
  overrides: Partial<BackupTransport> = {},
): BackupTransport {
  return {
    canShare: () => false,
    share: async () => {},
    download: vi.fn(),
    ...overrides,
  };
}

function renderScreen(transport = makeTransport(), nav = makeNav()) {
  render(
    <NavigationContext.Provider value={nav}>
      <BackupScreen transport={transport} />
    </NavigationContext.Provider>,
  );
  return { nav, transport };
}

/** 1 jeu, 2 joueurs (dont 1 archivé), 3 parties. */
async function seed() {
  const game = await gameRepository.create({
    name: 'Catan',
    type: 'competitive',
  });
  const lea = await playerRepository.create({ name: 'Léa' });
  const tom = await playerRepository.create({ name: 'Tom' });
  await playerRepository.archive(tom.id);
  for (let i = 0; i < 3; i++) {
    await playRepository.create({
      gameId: game.id,
      participations: [{ playerId: lea.id, isWinner: true }],
    });
  }
}

describe('BackupScreen', () => {
  it('empty app: « Jamais », nothing to shelter, dormant CTA, no chip', async () => {
    renderScreen();
    expect(
      await screen.findByRole('heading', { name: 'Sauvegarde' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Jamais')).toBeInTheDocument();
    expect(
      screen.getByText('Rien à mettre à l’abri pour l’instant'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Sauvegarder maintenant' }),
    ).toBeDisabled();
    expect(
      screen.getByText('Dans l’app aujourd’hui : 0 jeu · 0 joueur · 0 partie'),
    ).toBeInTheDocument();
  });

  it('never backed up with plays: coral chip counts them; footer counts archived players too', async () => {
    await seed();
    renderScreen();
    expect(
      await screen.findByText('3 parties pas encore à l’abri'),
    ).toBeInTheDocument();
    expect(screen.getByText('Jamais')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Sauvegarder maintenant' }),
    ).toBeEnabled();
    expect(
      screen.getByText(
        'Dans l’app aujourd’hui : 1 jeu · 2 joueurs · 3 parties',
      ),
    ).toBeInTheDocument();
  });

  it('saving builds the file, delivers it, records the date and flips to « Tout est à l’abri »', async () => {
    await seed();
    const user = userEvent.setup();
    const { transport } = renderScreen();
    await screen.findByText('3 parties pas encore à l’abri');
    await user.click(
      screen.getByRole('button', { name: 'Sauvegarder maintenant' }),
    );
    expect(await screen.findByText('Tout est à l’abri')).toBeInTheDocument();
    expect(screen.getByText('Aujourd’hui')).toBeInTheDocument();
    expect(transport.download).toHaveBeenCalledTimes(1);
    const file = vi.mocked(transport.download).mock.calls[0]![0];
    expect(file.name).toBe(backupFileName(new Date()));
    expect(await backupRepository.getLastBackupAt()).not.toBeNull();
  });

  it('a cancelled share leaves the screen as it was', async () => {
    await seed();
    const user = userEvent.setup();
    const share = vi.fn(async () => {
      throw new DOMException('cancelled', 'AbortError');
    });
    renderScreen(makeTransport({ canShare: () => true, share }));
    await screen.findByText('3 parties pas encore à l’abri');
    await user.click(
      screen.getByRole('button', { name: 'Sauvegarder maintenant' }),
    );
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    expect(
      screen.getByText('3 parties pas encore à l’abri'),
    ).toBeInTheDocument();
    expect(await backupRepository.getLastBackupAt()).toBeNull();
  });

  it('back calls pop', async () => {
    const user = userEvent.setup();
    const { nav } = renderScreen();
    await user.click(await screen.findByRole('button', { name: 'Retour' }));
    expect(nav.pop).toHaveBeenCalledTimes(1);
  });

  it('a successful restore resets to the root', async () => {
    const user = userEvent.setup();
    const { nav } = renderScreen();
    await screen.findByText('Jamais');
    const text = serializeBackup(
      {
        games: [{ id: 'g1', name: 'Azul', type: 'competitive' }],
        players: [],
        plays: [],
        participations: [],
      },
      new Date(),
    );
    fireEvent.change(screen.getByTestId('restore-file-input'), {
      target: {
        files: [new File([text], 'b.json', { type: 'application/json' })],
      },
    });
    const dialog = await screen.findByRole('dialog');
    await user.click(
      await within(dialog).findByRole('button', { name: 'Restaurer' }),
    );
    await waitFor(() => expect(nav.resetToRoot).toHaveBeenCalledOnce());
    expect((await db.games.toArray()).map((g) => g.name)).toEqual(['Azul']);
  });

  it('a failed load shows an alert instead of a blank screen', async () => {
    vi.spyOn(backupRepository, 'readAll').mockRejectedValueOnce(
      new Error('idb'),
    );
    renderScreen();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      BACKUP_LOAD_FAILED_MESSAGE,
    );
  });

  it('a failure to record the date after delivery shows an alert', async () => {
    await seed();
    const user = userEvent.setup();
    vi.spyOn(backupRepository, 'markBackedUp').mockRejectedValueOnce(
      new Error('idb'),
    );
    const { transport } = renderScreen();
    await screen.findByText('3 parties pas encore à l’abri');
    await user.click(
      screen.getByRole('button', { name: 'Sauvegarder maintenant' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      BACKUP_MARK_FAILED_MESSAGE,
    );
    expect(transport.download).toHaveBeenCalledTimes(1);
    expect(
      screen.getByText('3 parties pas encore à l’abri'),
    ).toBeInTheDocument();
  });

  it('a rejected restore file shows its alert inside the « Restaurer » section', async () => {
    renderScreen();
    await screen.findByText('Jamais');
    fireEvent.change(screen.getByTestId('restore-file-input'), {
      target: {
        files: [
          new File(['{"hello":"world"}'], 'nope.json', {
            type: 'application/json',
          }),
        ],
      },
    });
    const section = (await screen.findByRole('alert')).closest('section');
    expect(section).not.toBeNull();
    expect(
      within(section!).getByRole('button', {
        name: 'Restaurer depuis un fichier…',
      }),
    ).toBeInTheDocument();
  });

  it('two rapid taps on « Sauvegarder maintenant » deliver the file once', async () => {
    await seed();
    const { transport } = renderScreen();
    const button = await screen.findByRole('button', {
      name: 'Sauvegarder maintenant',
    });
    await screen.findByText('3 parties pas encore à l’abri');
    fireEvent.click(button);
    fireEvent.click(button);
    expect(await screen.findByText('Tout est à l’abri')).toBeInTheDocument();
    expect(transport.download).toHaveBeenCalledTimes(1);
  });

  it('a transport that throws shows an alert and records nothing', async () => {
    await seed();
    const user = userEvent.setup();
    renderScreen(
      makeTransport({
        download: () => {
          throw new Error('boom');
        },
      }),
    );
    await screen.findByText('3 parties pas encore à l’abri');
    await user.click(
      screen.getByRole('button', { name: 'Sauvegarder maintenant' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      BACKUP_DELIVERY_FAILED_MESSAGE,
    );
    expect(await backupRepository.getLastBackupAt()).toBeNull();
  });
});
