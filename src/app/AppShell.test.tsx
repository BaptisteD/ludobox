import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/db/db';
import { gameRepository } from '@/db/gameRepository';
import { playerRepository } from '@/db/playerRepository';
import { AppShell } from './AppShell';
import { NavigationProvider } from './navigation/NavigationProvider';
import { PlayCelebrationProvider } from './PlayCelebration';
import { ToastProvider } from './ToastProvider';

function renderShell() {
  return render(
    <NavigationProvider>
      <PlayCelebrationProvider>
        <ToastProvider>
          <AppShell />
        </ToastProvider>
      </PlayCelebrationProvider>
    </NavigationProvider>,
  );
}

const bottomBar = () =>
  screen.queryByRole('navigation', { name: 'Navigation principale' });

beforeEach(async () => {
  // Reset session history between tests so back() behaves predictably.
  window.history.replaceState(null, '', '/');
  await Promise.all(db.tables.map((t) => t.clear()));
});

afterEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe('AppShell — shell & tabs', () => {
  it('launches on Collection with the bottom bar showing both entries', async () => {
    renderShell();
    await screen.findByText('Aucun jeu pour l’instant');
    const bar = bottomBar();
    expect(bar).toBeInTheDocument();
    expect(within(bar!).getByText('Collection')).toBeInTheDocument();
    expect(within(bar!).getByText('Joueurs')).toBeInTheDocument();
    expect(
      within(bar!).getByRole('button', { name: /Collection/ }),
    ).toHaveAttribute('aria-current', 'page');
  });

  it('switches space when the other entry is tapped', async () => {
    const user = userEvent.setup();
    renderShell();
    await user.click(screen.getByRole('button', { name: /Joueurs/ }));
    expect(screen.getByRole('button', { name: /Joueurs/ })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('opens a player fiche from Joueurs and pops back (generic stack)', async () => {
    await playerRepository.create({ name: 'Mona' });
    const user = userEvent.setup();
    renderShell();
    await user.click(screen.getByRole('button', { name: /Joueurs/ }));

    await user.click(
      await screen.findByRole('button', { name: 'Mona, 0 partie' }),
    );
    expect(screen.getByTestId('player-detail')).toBeInTheDocument();
    expect(bottomBar()).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Retour' }));
    await waitFor(() => expect(bottomBar()).toBeInTheDocument());
    expect(screen.queryByTestId('player-detail')).not.toBeInTheDocument();
  });
});

describe('AppShell — Collection journey', () => {
  it('creates a game through the form; it appears in the list on return', async () => {
    const user = userEvent.setup();
    renderShell();

    await screen.findByText(/aucun jeu/i);
    await user.click(screen.getByRole('button', { name: 'Ajouter un jeu' }));
    await user.type(await screen.findByLabelText('Nom du jeu'), 'Catan');
    await user.click(screen.getByRole('radio', { name: 'Compétitif' }));
    await user.click(screen.getByRole('button', { name: 'Créer le jeu' }));

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Catan, 0 partie' }),
      ).toBeInTheDocument(),
    );
    expect(bottomBar()).toBeInTheDocument();
  });

  it('opens a game detail (bottom bar hidden) and pops back', async () => {
    await gameRepository.create({ name: 'Azul', type: 'competitive' });
    const user = userEvent.setup();
    renderShell();

    await user.click(
      await screen.findByRole('button', { name: 'Azul, 0 partie' }),
    );
    expect(screen.getByTestId('game-detail')).toBeInTheDocument();
    expect(bottomBar()).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Retour' }));
    await waitFor(() => expect(bottomBar()).toBeInTheDocument());
  });

  it('deletes a game from its detail and returns to the list without it', async () => {
    await gameRepository.create({ name: 'Azul', type: 'competitive' });
    const user = userEvent.setup();
    renderShell();

    await user.click(
      await screen.findByRole('button', { name: 'Azul, 0 partie' }),
    );
    await user.click(screen.getByRole('button', { name: 'Options du jeu' }));
    await user.click(
      screen.getByRole('menuitem', { name: 'Supprimer le jeu' }),
    );
    await user.click(screen.getByRole('button', { name: 'Supprimer le jeu' }));

    await waitFor(() => expect(bottomBar()).toBeInTheDocument());
    expect(await screen.findByText(/aucun jeu/i)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Azul/ }),
    ).not.toBeInTheDocument();
  });

  it('edits a game from its detail; the new name shows on the list', async () => {
    await gameRepository.create({ name: 'Azul', type: 'competitive' });
    const user = userEvent.setup();
    renderShell();

    await user.click(
      await screen.findByRole('button', { name: 'Azul, 0 partie' }),
    );
    await user.click(screen.getByRole('button', { name: 'Options du jeu' }));
    await user.click(screen.getByRole('menuitem', { name: 'Modifier le jeu' }));

    const name = await screen.findByLabelText('Nom du jeu');
    await user.clear(name);
    await user.type(name, 'Azul Maître');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));

    // Saving an edit returns to the detail (recomputed), then back to the list.
    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: 'Azul Maître' }),
      ).toBeInTheDocument(),
    );
    await user.click(screen.getByRole('button', { name: 'Retour' }));
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Azul Maître, 0 partie' }),
      ).toBeInTheDocument(),
    );
  });
});

describe('AppShell — play-form journey', () => {
  it('logs a competitive play from the CTA and returns with updated history', async () => {
    await gameRepository.create({ name: 'Catan', type: 'competitive' });
    await playerRepository.create({ name: 'Léa' });
    const user = userEvent.setup();
    renderShell();

    await user.click(
      await screen.findByRole('button', { name: 'Catan, 0 partie' }),
    );
    await user.click(
      screen.getByRole('button', { name: /ajouter une partie/i }),
    );

    await screen.findByText('Nouvelle partie');
    await user.type(screen.getByLabelText('Ajouter un joueur'), 'Lé');
    await user.click(
      await screen.findByRole('option', { name: /Léa/ }, { timeout: 5000 }),
    );
    await user.type(screen.getByLabelText(/Score de Léa/), '99');
    await user.click(screen.getByRole('switch', { name: /Léa a gagné/ }));
    await user.click(
      screen.getByRole('button', { name: 'Enregistrer la partie' }),
    );

    // The save pops the form, GameDetail remounts and consumes the celebration;
    // give that async chain headroom so the assertion never flakes under load.
    // The toast is announced from the shell's persistent status region.
    expect(
      await screen.findByText('Nouveau record, Léa', undefined, {
        timeout: 5000,
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Nouveau record, Léa');
    expect(
      await screen.findByTestId('history', undefined, { timeout: 5000 }),
    ).toHaveTextContent('Léa');
  });
});

describe('AppShell — landmarks', () => {
  /** Sectioning ancestors that demote a <header> from the banner role. */
  const SECTIONING = 'main, article, aside, nav, section';

  it('wraps every screen in a single main; no header is a page banner', async () => {
    await gameRepository.create({ name: 'Catan', type: 'competitive' });
    const user = userEvent.setup();
    renderShell();

    const main = screen.getByRole('main');
    expect(screen.getAllByRole('main')).toHaveLength(1);
    for (const header of document.querySelectorAll('header')) {
      expect(main.contains(header)).toBe(true);
      expect(header.closest(SECTIONING)).not.toBeNull();
    }

    await user.click(await screen.findByRole('button', { name: /^Catan/ }));
    await screen.findByTestId('game-detail');
    for (const header of document.querySelectorAll('header')) {
      expect(main.contains(header)).toBe(true);
    }
    expect(screen.getAllByRole('main')).toHaveLength(1);
  });
});

describe('AppShell — backup screen', () => {
  it('opens Sauvegarde from the Collection header icon, hides the bottom bar, pops back', async () => {
    const user = userEvent.setup();
    renderShell();

    await user.click(await screen.findByRole('button', { name: 'Sauvegarde' }));
    expect(
      await screen.findByRole('heading', { name: 'Sauvegarde' }),
    ).toBeInTheDocument();
    expect(bottomBar()).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Retour' }));
    await waitFor(() => expect(bottomBar()).toBeInTheDocument());
    expect(
      await screen.findByRole('button', { name: 'Sauvegarde' }),
    ).toBeInTheDocument();
  });
});
