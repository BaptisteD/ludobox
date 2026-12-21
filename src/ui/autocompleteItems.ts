/**
 * The autocomplete's data contract, kept apart from the component so the
 * owning field (PlayForm) can drive the keyboard with the exact ordering the
 * listbox renders — one source of truth for "what is row N".
 */
import type { AvatarColor } from './Avatar';

export interface AutocompletePlayer {
  id: string;
  name: string;
  color?: AvatarColor;
}

export type AutocompleteItem =
  | { kind: 'player'; player: AutocompletePlayer }
  | { kind: 'create'; name: string };

/** Accessible name of the suggestion list. */
export const AUTOCOMPLETE_LABEL = 'Joueurs suggérés';

/**
 * Matching players, then the create-on-the-fly row when allowed and the name
 * is novel. An empty query lists every player in the given order (the caller
 * passes them most-recent first). A typed query matches case-insensitively by
 * substring and ranks the exact name first, then prefixes, then the rest —
 * row 0 is what Enter takes, so it has to be the player the user typed
 * (“Lou”, not “Clou”). Within a rank the given order is kept.
 */
export function autocompleteItems(
  query: string,
  players: ReadonlyArray<AutocompletePlayer>,
  canCreate: boolean,
): AutocompleteItem[] {
  const trimmed = query.trim();
  const needle = trimmed.toLowerCase();
  const matches = needle ? rankMatches(needle, players) : players;
  const hasExact = players.some((p) => p.name.toLowerCase() === needle);
  const items: AutocompleteItem[] = matches.map((player) => ({
    kind: 'player',
    player,
  }));
  if (canCreate && trimmed !== '' && !hasExact) {
    items.push({ kind: 'create', name: trimmed });
  }
  return items;
}

function rankMatches(
  needle: string,
  players: ReadonlyArray<AutocompletePlayer>,
): AutocompletePlayer[] {
  const rank = (name: string): number => {
    const lower = name.toLowerCase();
    if (lower === needle) return 0;
    if (lower.startsWith(needle)) return 1;
    if (lower.includes(needle)) return 2;
    return -1;
  };
  return players
    .map((player, order) => ({ player, order, rank: rank(player.name) }))
    .filter((entry) => entry.rank >= 0)
    .sort((a, b) => a.rank - b.rank || a.order - b.order)
    .map((entry) => entry.player);
}

/** DOM id of the option at `index` inside the listbox `listboxId`. */
export function autocompleteOptionId(listboxId: string, index: number): string {
  return `${listboxId}-option-${index}`;
}
