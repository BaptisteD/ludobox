import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/db/db';
import { gameRepository } from '@/db/gameRepository';
import { playRepository } from '@/db/playRepository';
import { backupRepository } from '@/db/backupRepository';
import { DAY_MS } from '@/domain/backupReminder';
import { serializeBackup } from '@/domain/backupFile';
import { NavigationProvider } from '@/app/navigation/NavigationProvider';
import { CollectionScreen } from './CollectionScreen';

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});
afterEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

function renderScreen(focusNonce = 0, scrollResetNonce = 0) {
  return render(
    <NavigationProvider>
      <CollectionScreen
        focusNonce={focusNonce}
        scrollResetNonce={scrollResetNonce}
      />
    </NavigationProvider>,
  );
}

describe('CollectionScreen', () => {
  it('shows an inviting empty state with the create CTA when there is no game', async () => {
    renderScreen();
    expect(await screen.findByText(/aucun jeu/i)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Ajouter un jeu' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /partie/ })).toBeNull();
  });

  it('lists games alphabetically with a read-time play count and unit', async () => {
    const catan = await gameRepository.create({
      name: 'Catan',
      type: 'competitive',
    });
    await gameRepository.create({ name: 'Azul', type: 'competitive' });
    await playRepository.create({
      gameId: catan.id,
      participations: [{ playerId: 'a', isWinner: true }],
    });
    await playRepository.create({
      gameId: catan.id,
      participations: [{ playerId: 'b', isWinner: true }],
    });

    renderScreen();

    const rows = await screen.findAllByRole('button', {
      name: /, \d+ parties?$/,
    });
    expect(rows.map((r) => r.getAttribute('aria-label'))).toEqual([
      'Azul, 0 partie',
      'Catan, 2 parties',
    ]);
  });

  it('shows a count subtitle aggregating games and total plays', async () => {
    const catan = await gameRepository.create({
      name: 'Catan',
      type: 'competitive',
    });
    await gameRepository.create({ name: 'Azul', type: 'competitive' });
    await playRepository.create({
      gameId: catan.id,
      participations: [{ playerId: 'a', isWinner: true }],
    });
    await playRepository.create({
      gameId: catan.id,
      participations: [{ playerId: 'b', isWinner: true }],
    });

    renderScreen();

    expect(
      await screen.findByText('2 jeux · 2 parties consignées'),
    ).toBeInTheDocument();
  });

  it('uses singular agreement in the subtitle for one game and one play', async () => {
    const catan = await gameRepository.create({
      name: 'Catan',
      type: 'competitive',
    });
    await playRepository.create({
      gameId: catan.id,
      participations: [{ playerId: 'a', isWinner: true }],
    });

    renderScreen();

    expect(
      await screen.findByText('1 jeu · 1 partie consignée'),
    ).toBeInTheDocument();
  });

  it('hides the count subtitle in the empty state', async () => {
    renderScreen();
    expect(await screen.findByText(/aucun jeu/i)).toBeInTheDocument();
    expect(screen.queryByText(/consignée/)).toBeNull();
  });

  it('recomputes the list when the focus nonce bumps (return from a mutation)', async () => {
    const { rerender } = renderScreen(0);
    expect(await screen.findByText(/aucun jeu/i)).toBeInTheDocument();

    await gameRepository.create({ name: 'Catan', type: 'competitive' });
    rerender(
      <NavigationProvider>
        <CollectionScreen focusNonce={1} scrollResetNonce={0} />
      </NavigationProvider>,
    );

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Catan, 0 partie' }),
      ).toBeInTheDocument(),
    );
  });

  describe('backup integration', () => {
    async function seedCatanWithTwoPlays() {
      const catan = await gameRepository.create({
        name: 'Catan',
        type: 'competitive',
      });
      for (const playerId of ['a', 'b']) {
        await playRepository.create({
          gameId: catan.id,
          participations: [{ playerId, isWinner: true }],
        });
      }
    }

    it('header icon « Sauvegarde » without badge when there is nothing to shelter', async () => {
      renderScreen();
      const btn = await screen.findByRole('button', { name: 'Sauvegarde' });
      expect(btn.querySelector('[data-badge]')).toBeNull();
    });

    it('never backed up with plays: badge, full label, reminder callout under the CTA', async () => {
      await seedCatanWithTwoPlays();
      renderScreen();
      expect(
        await screen.findByRole('button', {
          name: 'Sauvegarde — 2 parties pas encore à l’abri',
        }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', {
          name: /Aucune sauvegarde pour l’instant/,
        }),
      ).toBeInTheDocument();
    });

    it('a fresh backup (today) hides both badge and callout', async () => {
      await seedCatanWithTwoPlays();
      await backupRepository.markBackedUp(new Date());
      renderScreen();
      expect(
        await screen.findByRole('button', { name: /^Catan, / }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Sauvegarde' }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /Dernière sauvegarde/ }),
      ).toBeNull();
      expect(
        screen.queryByRole('button', { name: /Aucune sauvegarde/ }),
      ).toBeNull();
    });

    it('« Me le rappeler plus tard » hides the callout for 7 days and keeps the badge', async () => {
      await seedCatanWithTwoPlays();
      const user = userEvent.setup();
      renderScreen();
      await user.click(
        await screen.findByRole('button', { name: 'Me le rappeler plus tard' }),
      );
      await waitFor(() =>
        expect(
          screen.queryByRole('button', { name: /Aucune sauvegarde/ }),
        ).toBeNull(),
      );
      expect(
        screen.getByRole('button', { name: /^Sauvegarde — / }),
      ).toBeInTheDocument();
      const until = await backupRepository.getReminderSnoozedUntil();
      expect(until!.getTime() - Date.now()).toBeGreaterThan(6.9 * DAY_MS);
    });

    it('empty state offers « J’ai une sauvegarde à restaurer », and a restore refreshes the list in place', async () => {
      const user = userEvent.setup();
      const valid = serializeBackup(
        {
          games: [{ id: 'g1', name: 'Catan', type: 'competitive' }],
          players: [{ id: 'p1', name: 'Léa', status: 'active' }],
          plays: [
            {
              id: 'pl1',
              gameId: 'g1',
              playedAt: new Date(2026, 8, 1),
              createdAt: new Date(2026, 8, 1, 20),
            },
            {
              id: 'pl2',
              gameId: 'g1',
              playedAt: new Date(2026, 8, 2),
              createdAt: new Date(2026, 8, 2, 20),
            },
          ],
          participations: [
            {
              id: 'pa1',
              playId: 'pl1',
              playerId: 'p1',
              score: null,
              isWinner: true,
            },
            {
              id: 'pa2',
              playId: 'pl2',
              playerId: 'p1',
              score: null,
              isWinner: true,
            },
          ],
        },
        new Date(2026, 8, 25),
      );
      renderScreen();
      await screen.findByRole('button', {
        name: 'J’ai une sauvegarde à restaurer',
      });
      fireEvent.change(screen.getByTestId('restore-file-input'), {
        target: { files: [new File([valid], 'b.json')] },
      });
      await user.click(
        await screen.findByRole('button', { name: 'Restaurer' }),
      );
      expect(
        await screen.findByRole('button', { name: 'Catan, 2 parties' }),
      ).toBeInTheDocument();
    });
  });
});
