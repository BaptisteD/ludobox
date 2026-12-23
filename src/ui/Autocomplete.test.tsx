import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Autocomplete, type AutocompletePlayer } from './Autocomplete';
import { autocompleteItems } from './autocompleteItems';

const PLAYERS: AutocompletePlayer[] = [
  { id: '1', name: 'Camille', color: 'coral' },
  { id: '2', name: 'Théo', color: 'teal' },
  { id: '3', name: 'Camille-Anne', color: 'blue' },
];

describe('Autocomplete', () => {
  it('filters matches case-insensitively by the query', () => {
    render(
      <Autocomplete
        query="cam"
        players={PLAYERS}
        onSelect={() => {}}
        onCreate={() => {}}
      />,
    );

    expect(
      screen.getByRole('option', { name: /^Camille$/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('option', { name: /Camille-Anne/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('option', { name: /Théo/ }),
    ).not.toBeInTheDocument();
  });

  it('selects the clicked player', async () => {
    const onSelect = vi.fn();
    render(<Autocomplete query="Théo" players={PLAYERS} onSelect={onSelect} />);

    await userEvent.click(screen.getByRole('option', { name: /Théo/ }));
    expect(onSelect).toHaveBeenCalledWith(PLAYERS[1]);
  });

  it('offers a create-on-the-fly row for a novel name', async () => {
    const onCreate = vi.fn();
    render(
      <Autocomplete
        query="Zoé"
        players={PLAYERS}
        onSelect={() => {}}
        onCreate={onCreate}
      />,
    );

    const createRow = screen.getByRole('option', { name: /Créer « Zoé »/ });
    await userEvent.click(createRow);
    expect(onCreate).toHaveBeenCalledWith('Zoé');
  });

  it('hides the create row when the name already exists exactly', () => {
    render(
      <Autocomplete
        query="Camille"
        players={PLAYERS}
        onSelect={() => {}}
        onCreate={() => {}}
      />,
    );

    expect(screen.queryByText(/Créer «/)).not.toBeInTheDocument();
  });

  it('omits the create row when no onCreate is given', () => {
    render(<Autocomplete query="Zoé" players={PLAYERS} onSelect={() => {}} />);
    expect(screen.queryByText(/Créer «/)).not.toBeInTheDocument();
  });
});

describe('Autocomplete — sémantique listbox', () => {
  it('exposes a labelled listbox whose rows are all options, create row included', () => {
    render(
      <Autocomplete
        id="suggestions"
        query="Zoé"
        players={PLAYERS}
        onSelect={() => {}}
        onCreate={() => {}}
      />,
    );

    const listbox = screen.getByRole('listbox', { name: 'Joueurs suggérés' });
    expect(listbox).toHaveAttribute('id', 'suggestions');
    expect(
      screen.getByRole('option', { name: /Créer « Zoé »/ }),
    ).toBeInTheDocument();
  });

  it('marks the active row with aria-selected and a stable id', () => {
    render(
      <Autocomplete
        id="suggestions"
        query=""
        players={PLAYERS}
        activeIndex={1}
        onSelect={() => {}}
      />,
    );

    const options = screen.getAllByRole('option');
    expect(options[1]).toHaveAttribute('aria-selected', 'true');
    expect(options[1]).toHaveAttribute('id', 'suggestions-option-1');
    expect(options[0]).toHaveAttribute('aria-selected', 'false');
    expect(options[2]).toHaveAttribute('aria-selected', 'false');
  });

  it('keeps its options out of the tab order (focus stays in the field)', () => {
    render(<Autocomplete query="" players={PLAYERS} onSelect={() => {}} />);
    for (const option of screen.getAllByRole('option')) {
      expect(option).toHaveAttribute('tabindex', '-1');
    }
  });

  it('autocompleteItems lists matches first, then the create row', () => {
    expect(autocompleteItems('cam', PLAYERS, true)).toEqual([
      { kind: 'player', player: PLAYERS[0] },
      { kind: 'player', player: PLAYERS[2] },
      { kind: 'create', name: 'cam' },
    ]);
    expect(autocompleteItems('Camille', PLAYERS, true)).toEqual([
      { kind: 'player', player: PLAYERS[0] },
      { kind: 'player', player: PLAYERS[2] },
    ]);
    expect(autocompleteItems('', PLAYERS, true)).toHaveLength(3);
    expect(autocompleteItems('Zoé', PLAYERS, false)).toEqual([]);
  });

  it('autocompleteItems ranks the exact match first, then prefixes, then substrings', () => {
    // Enter with no active option takes row 0: it must be the player the user
    // typed, not whoever happens to contain the letters.
    const names = (q: string, players: AutocompletePlayer[]) =>
      autocompleteItems(q, players, true).map((i) =>
        i.kind === 'player' ? i.player.name : `+${i.name}`,
      );
    const lou = [
      { id: '1', name: 'Clou' },
      { id: '2', name: 'Louis' },
      { id: '3', name: 'Lou' },
    ];
    expect(names('lou', lou)).toEqual(['Lou', 'Louis', 'Clou']);
    expect(
      names('Tom', [
        { id: '1', name: 'Tommy' },
        { id: '2', name: 'Tom' },
      ]),
    ).toEqual(['Tom', 'Tommy']);
    // Within a rank the given order (recency) is kept; the create row trails.
    expect(
      names('ma', [
        { id: '1', name: 'Marie' },
        { id: '2', name: 'Manon' },
      ]),
    ).toEqual(['Marie', 'Manon', '+ma']);
  });

  it('autocompleteItems keeps the given order for an empty query', () => {
    const recentFirst = [PLAYERS[2], PLAYERS[0], PLAYERS[1]];
    expect(
      autocompleteItems('', recentFirst, true).map((i) =>
        i.kind === 'player' ? i.player.name : '',
      ),
    ).toEqual(['Camille-Anne', 'Camille', 'Théo']);
  });
});
