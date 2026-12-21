import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/db/db';
import { gameRepository } from '@/db/gameRepository';
import { playerRepository } from '@/db/playerRepository';
import { playRepository } from '@/db/playRepository';
import { participationRepository } from '@/db/participationRepository';
import { NavigationProvider } from '@/app/navigation/NavigationProvider';
import { PlayCelebrationProvider } from '@/app/PlayCelebration';
import type { Screen } from '@/app/navigation/types';
import { PlayForm } from './PlayForm';

beforeEach(async () => {
  window.history.replaceState(null, '', '/');
  await Promise.all(db.tables.map((t) => t.clear()));
});
afterEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

function renderForm(screenProp: Extract<Screen, { kind: 'play-form' }>) {
  return render(
    <NavigationProvider>
      <PlayCelebrationProvider>
        <PlayForm screen={screenProp} />
      </PlayCelebrationProvider>
    </NavigationProvider>,
  );
}

const createScreen = (
  gameId: string,
): Extract<Screen, { kind: 'play-form' }> => ({
  kind: 'play-form',
  mode: 'create',
  gameId,
  origin: 'game',
  id: gameId,
  depth: 2,
});

describe('PlayForm — competitive create', () => {
  it('keeps Save dormant with the hint until a winner is designated', async () => {
    const g = await gameRepository.create({
      name: 'Catan',
      type: 'competitive',
    });
    await playerRepository.create({ name: 'Léa' });
    const user = userEvent.setup();
    renderForm(createScreen(g.id));

    await screen.findByText('Nouvelle partie');
    await user.type(screen.getByLabelText('Ajouter un joueur'), 'Lé');
    await user.click(await screen.findByRole('option', { name: /Léa/ }));

    const save = screen.getByRole('button', { name: 'Enregistrer la partie' });
    expect(save).toBeDisabled();
    expect(
      screen.getByText('Désigne le gagnant pour enregistrer la partie.'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('switch', { name: /Léa a gagné/ }));
    expect(save).toBeEnabled();
  });

  it('persists the play with a score and winner', async () => {
    const g = await gameRepository.create({
      name: 'Catan',
      type: 'competitive',
    });
    await playerRepository.create({ name: 'Léa' });
    const user = userEvent.setup();
    renderForm(createScreen(g.id));

    await screen.findByText('Nouvelle partie');
    await user.type(screen.getByLabelText('Ajouter un joueur'), 'Lé');
    await user.click(await screen.findByRole('option', { name: /Léa/ }));
    await user.type(screen.getByLabelText(/Score de Léa/), '142');
    await user.click(screen.getByRole('switch', { name: /Léa a gagné/ }));
    await user.click(
      screen.getByRole('button', { name: 'Enregistrer la partie' }),
    );

    await waitFor(async () => {
      const all = await playRepository.listByGame(g.id);
      expect(all).toHaveLength(1);
    });
    const [play] = await playRepository.listByGame(g.id);
    const parts = await participationRepository.listByPlay(play.id);
    expect(parts[0]).toMatchObject({ score: 142, isWinner: true });
  });

  it('accepts ex-aequo (multiple winners) and persists both', async () => {
    const g = await gameRepository.create({
      name: 'Catan',
      type: 'competitive',
    });
    await playerRepository.create({ name: 'Léa' });
    await playerRepository.create({ name: 'Tom' });
    const user = userEvent.setup();
    renderForm(createScreen(g.id));

    await screen.findByText('Nouvelle partie');
    await user.type(screen.getByLabelText('Ajouter un joueur'), 'Lé');
    await user.click(await screen.findByRole('option', { name: /Léa/ }));
    await user.type(screen.getByLabelText('Ajouter un joueur'), 'Tom');
    await user.click(await screen.findByRole('option', { name: /Tom/ }));

    await user.click(screen.getByRole('switch', { name: /Léa a gagné/ }));
    await user.click(screen.getByRole('switch', { name: /Tom a gagné/ }));

    const save = screen.getByRole('button', { name: 'Enregistrer la partie' });
    expect(save).toBeEnabled();
    await user.click(save);

    await waitFor(async () => {
      const [play] = await playRepository.listByGame(g.id);
      expect(play).toBeTruthy();
    });
    const [play] = await playRepository.listByGame(g.id);
    const parts = await participationRepository.listByPlay(play.id);
    expect(parts.filter((p) => p.isWinner)).toHaveLength(2);
  });

  it('creates a player on the fly from the autocomplete', async () => {
    const g = await gameRepository.create({
      name: 'Catan',
      type: 'competitive',
    });
    const user = userEvent.setup();
    renderForm(createScreen(g.id));

    await screen.findByText('Nouvelle partie');
    await user.type(screen.getByLabelText('Ajouter un joueur'), 'Nina');
    // The Autocomplete create row renders as a button (not role="option")
    await user.click(
      await screen.findByRole('option', { name: /Créer .*Nina/ }),
    );
    await user.click(screen.getByRole('switch', { name: /Nina a gagné/ }));
    await user.click(
      screen.getByRole('button', { name: 'Enregistrer la partie' }),
    );

    await waitFor(async () =>
      expect((await playerRepository.getActive()).map((p) => p.name)).toContain(
        'Nina',
      ),
    );
  });
});

describe('PlayForm — cooperative create', () => {
  it('has no score/winner and Save is active with one participant', async () => {
    const g = await gameRepository.create({
      name: 'Pandémie',
      type: 'cooperative',
    });
    await playerRepository.create({ name: 'Léa' });
    const user = userEvent.setup();
    renderForm(createScreen(g.id));

    await screen.findByText('Nouvelle partie');
    await user.type(screen.getByLabelText('Ajouter un joueur'), 'Lé');
    await user.click(await screen.findByRole('option', { name: /Léa/ }));

    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    expect(
      screen.getByRole('radiogroup', { name: 'Résultat collectif' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Enregistrer la partie' }),
    ).toBeEnabled();
  });

  it('saves a cooperative play with its chosen collective result', async () => {
    const g = await gameRepository.create({
      name: 'Pandémie',
      type: 'cooperative',
    });
    await playerRepository.create({ name: 'Léa' });
    const user = userEvent.setup();
    renderForm(createScreen(g.id));

    await screen.findByText('Nouvelle partie');
    await user.type(screen.getByLabelText('Ajouter un joueur'), 'Lé');
    await user.click(await screen.findByRole('option', { name: /Léa/ }));
    await user.click(screen.getByRole('radio', { name: /Échec/ }));
    await user.click(
      screen.getByRole('button', { name: 'Enregistrer la partie' }),
    );

    await waitFor(async () => {
      const [play] = await playRepository.listByGame(g.id);
      expect(play?.coopResult).toBe('failure');
    });
  });
});

describe('PlayForm — edit', () => {
  it('pre-fills participants and persists a corrected score', async () => {
    const g = await gameRepository.create({
      name: 'Catan',
      type: 'competitive',
    });
    const lea = await playerRepository.create({ name: 'Léa' });
    const play = await playRepository.create({
      gameId: g.id,
      participations: [{ playerId: lea.id, isWinner: true, score: 10 }],
    });
    const user = userEvent.setup();
    renderForm({
      kind: 'play-form',
      mode: 'edit',
      playId: play.id,
      origin: 'game',
      id: play.id,
      depth: 2,
    });

    await screen.findByText('Modifier la partie');
    const score = await screen.findByLabelText(/Score de Léa/);
    await waitFor(() => expect(score).toHaveValue('10'));
    await user.clear(score);
    await user.type(score, '55');
    await user.click(
      screen.getByRole('button', { name: 'Enregistrer les modifications' }),
    );

    await waitFor(async () => {
      const parts = await participationRepository.listByPlay(play.id);
      expect(parts[0].score).toBe(55);
    });
  });

  it('deletes the play from the edit overflow menu', async () => {
    const g = await gameRepository.create({
      name: 'Catan',
      type: 'competitive',
    });
    const lea = await playerRepository.create({ name: 'Léa' });
    const play = await playRepository.create({
      gameId: g.id,
      participations: [{ playerId: lea.id, isWinner: true, score: 10 }],
    });
    const user = userEvent.setup();
    renderForm({
      kind: 'play-form',
      mode: 'edit',
      playId: play.id,
      origin: 'game',
      id: play.id,
      depth: 2,
    });

    await screen.findByText('Modifier la partie');
    await user.click(
      screen.getByRole('button', { name: 'Options de la partie' }),
    );
    await user.click(
      screen.getByRole('menuitem', { name: 'Supprimer la partie' }),
    );
    await user.click(
      screen.getByRole('button', { name: 'Supprimer la partie' }),
    );

    await waitFor(async () => {
      expect(await playRepository.get(play.id)).toBeUndefined();
    });
  });
});

describe('PlayForm — abandon guard', () => {
  it('prompts on Back when there are unsaved changes', async () => {
    const g = await gameRepository.create({
      name: 'Catan',
      type: 'competitive',
    });
    await playerRepository.create({ name: 'Léa' });
    const user = userEvent.setup();
    renderForm(createScreen(g.id));

    await screen.findByText('Nouvelle partie');
    await user.type(screen.getByLabelText('Ajouter un joueur'), 'Lé');
    await user.click(await screen.findByRole('option', { name: /Léa/ }));

    await user.click(screen.getByRole('button', { name: 'Retour' }));
    expect(
      await screen.findByRole('button', { name: 'Abandonner' }),
    ).toBeInTheDocument();
  });
});

describe('PlayForm — suggestions récentes', () => {
  it('opens this game’s recent players on focus, without typing', async () => {
    const catan = await gameRepository.create({
      name: 'Catan',
      type: 'competitive',
    });
    const risk = await gameRepository.create({
      name: 'Risk',
      type: 'competitive',
    });
    const lea = await playerRepository.create({ name: 'Léa' });
    const tom = await playerRepository.create({ name: 'Tom' });
    const max = await playerRepository.create({ name: 'Max' });
    const zoe = await playerRepository.create({ name: 'Zoé' });
    await playRepository.create({
      gameId: catan.id,
      playedAt: new Date('2026-05-01'),
      participations: [
        { playerId: lea.id, isWinner: true, score: 10 },
        { playerId: tom.id, score: 5 },
        { playerId: max.id, score: 3 },
      ],
    });
    await playRepository.create({
      gameId: risk.id,
      playedAt: new Date('2026-05-02'),
      participations: [{ playerId: zoe.id, isWinner: true, score: 1 }],
    });

    const user = userEvent.setup();
    renderForm(createScreen(catan.id));
    await screen.findByText('Nouvelle partie');

    await user.click(screen.getByLabelText('Ajouter un joueur'));

    expect(
      await screen.findByRole('option', { name: /Léa/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Tom/ })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Max/ })).toBeInTheDocument();
    // 3 recents for this game fill the cap → Zoé (other game) is not offered.
    expect(
      screen.queryByRole('option', { name: /Zoé/ }),
    ).not.toBeInTheDocument();
  });

  it('falls back to alphabetical active players (capped) with no history', async () => {
    const catan = await gameRepository.create({
      name: 'Catan',
      type: 'competitive',
    });
    await playerRepository.create({ name: 'Zoé' });
    await playerRepository.create({ name: 'Ana' });
    await playerRepository.create({ name: 'Max' });
    await playerRepository.create({ name: 'Bob' });

    const user = userEvent.setup();
    renderForm(createScreen(catan.id));
    await screen.findByText('Nouvelle partie');

    await user.click(screen.getByLabelText('Ajouter un joueur'));

    expect(
      await screen.findByRole('option', { name: /Ana/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Bob/ })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Max/ })).toBeInTheDocument();
    // Zoé is alphabetically last → beyond the 3-suggestion cap.
    expect(
      screen.queryByRole('option', { name: /Zoé/ }),
    ).not.toBeInTheDocument();
    expect(screen.getAllByRole('option')).toHaveLength(3);
  });

  it('lets you pick recent players one after another without typing', async () => {
    const catan = await gameRepository.create({
      name: 'Catan',
      type: 'competitive',
    });
    const lea = await playerRepository.create({ name: 'Léa' });
    const tom = await playerRepository.create({ name: 'Tom' });
    await playRepository.create({
      gameId: catan.id,
      playedAt: new Date('2026-05-01'),
      participations: [
        { playerId: lea.id, isWinner: true, score: 10 },
        { playerId: tom.id, score: 5 },
      ],
    });

    const user = userEvent.setup();
    renderForm(createScreen(catan.id));
    await screen.findByText('Nouvelle partie');

    await user.click(screen.getByLabelText('Ajouter un joueur'));
    await user.click(await screen.findByRole('option', { name: /Léa/ }));
    // Léa is now a participant; popover stays open with Tom still offered.
    expect(screen.getByLabelText('Score de Léa')).toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: /Tom/ }));
    expect(screen.getByLabelText('Score de Tom')).toBeInTheDocument();
    // Nothing left to suggest → popover gone.
    expect(screen.queryByRole('option')).not.toBeInTheDocument();
  });

  it('closes the suggestions when clicking outside the field', async () => {
    const catan = await gameRepository.create({
      name: 'Catan',
      type: 'competitive',
    });
    await playerRepository.create({ name: 'Léa' });

    const user = userEvent.setup();
    renderForm(createScreen(catan.id));
    await screen.findByText('Nouvelle partie');

    await user.click(screen.getByLabelText('Ajouter un joueur'));
    expect(
      await screen.findByRole('option', { name: /Léa/ }),
    ).toBeInTheDocument();

    await user.click(screen.getByText('Nouvelle partie')); // outside the field
    expect(
      screen.queryByRole('option', { name: /Léa/ }),
    ).not.toBeInTheDocument();
  });

  it('closes the suggestions when tabbing out of the field', async () => {
    const catan = await gameRepository.create({
      name: 'Catan',
      type: 'competitive',
    });
    await playerRepository.create({ name: 'Léa' });

    const user = userEvent.setup();
    renderForm(createScreen(catan.id));
    await screen.findByText('Nouvelle partie');

    await user.click(screen.getByLabelText('Ajouter un joueur'));
    expect(
      await screen.findByRole('option', { name: /Léa/ }),
    ).toBeInTheDocument();

    await user.tab();
    expect(
      screen.queryByRole('option', { name: /Léa/ }),
    ).not.toBeInTheDocument();
  });
});

describe('PlayForm — ajout de joueur au clavier', () => {
  async function setup() {
    const catan = await gameRepository.create({
      name: 'Catan',
      type: 'competitive',
    });
    await playerRepository.create({ name: 'Léa' });
    await playerRepository.create({ name: 'Tom' });
    const user = userEvent.setup();
    renderForm(createScreen(catan.id));
    await screen.findByText('Nouvelle partie');
    return { user, field: screen.getByLabelText('Ajouter un joueur') };
  }

  it('exposes the field as a combobox wired to the suggestion listbox', async () => {
    const { user, field } = await setup();

    expect(field).toHaveAttribute('role', 'combobox');
    expect(field).toHaveAttribute('aria-expanded', 'false');

    await user.click(field);
    const listbox = await screen.findByRole('listbox', {
      name: 'Joueurs suggérés',
    });
    expect(field).toHaveAttribute('aria-expanded', 'true');
    expect(field).toHaveAttribute('aria-controls', listbox.id);
    expect(field).not.toHaveAttribute('aria-activedescendant');
  });

  it('Enter adds the first match of what was typed', async () => {
    const { user, field } = await setup();

    await user.type(field, 'Lé');
    await screen.findByRole('option', { name: /Léa/ });
    await user.keyboard('{Enter}');

    expect(screen.getByLabelText('Score de Léa')).toBeInTheDocument();
    expect(field).toHaveValue('');
  });

  it('Enter creates the typed name on the fly when nothing matches', async () => {
    const { user, field } = await setup();

    await user.type(field, 'Zoé');
    await screen.findByRole('option', { name: /Créer « Zoé »/ });
    await user.keyboard('{Enter}');

    expect(screen.getByLabelText('Score de Zoé')).toBeInTheDocument();
    expect(field).toHaveValue('');
  });

  it('ArrowDown/ArrowUp move the active option and Enter picks it', async () => {
    const { user, field } = await setup();

    await user.click(field);
    const options = await screen.findAllByRole('option');
    expect(options).toHaveLength(2);
    expect(options[0]).toBe(screen.getByRole('option', { name: /Léa/ }));
    expect(options[1]).toBe(screen.getByRole('option', { name: /Tom/ }));

    await user.keyboard('{ArrowDown}');
    expect(options[0]).toHaveAttribute('aria-selected', 'true');
    expect(field).toHaveAttribute('aria-activedescendant', options[0].id);

    await user.keyboard('{ArrowDown}');
    expect(options[1]).toHaveAttribute('aria-selected', 'true');
    expect(field).toHaveAttribute('aria-activedescendant', options[1].id);

    await user.keyboard('{ArrowDown}'); // wraps to the first
    expect(options[0]).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowUp}'); // wraps to the last
    expect(options[1]).toHaveAttribute('aria-selected', 'true');

    await user.keyboard('{Enter}');
    expect(screen.getByLabelText('Score de Tom')).toBeInTheDocument();
    expect(screen.queryByLabelText('Score de Léa')).not.toBeInTheDocument();
  });

  it('Enter with nothing typed and nothing highlighted adds nobody', async () => {
    const { user, field } = await setup();

    await user.click(field);
    await screen.findAllByRole('option');
    await user.keyboard('{Enter}');

    expect(screen.queryByLabelText(/Score de/)).not.toBeInTheDocument();
  });

  it('Escape closes the suggestions and keeps the typed text', async () => {
    const { user, field } = await setup();

    await user.type(field, 'Lé');
    await screen.findByRole('option', { name: /Léa/ });
    await user.keyboard('{Escape}');

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(field).toHaveValue('Lé');
    expect(field).toHaveAttribute('aria-expanded', 'false');
  });
});
