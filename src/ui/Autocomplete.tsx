/**
 * Player autocomplete popover (DESIGN.md §Fiche partie components). White
 * surface, 2px outline + offset shadow, hairline dividers. Matching active
 * players (avatar + name) on top; a create-on-the-fly row on cream-raised with
 * a coral `+` disc when the typed name isn't already an exact match.
 *
 * Filtering is case-insensitive substring; an empty query lists all players
 * with no create row. Presentational + filtering only — selection/creation are
 * delegated to the caller.
 *
 * Semantics: a labelled `listbox` whose rows are all `option`s (create row
 * included). The owning field drives it as a combobox: it passes the listbox
 * `id` (to point `aria-controls` / `aria-activedescendant` at it) and the
 * `activeIndex` it moves with the arrow keys. Options stay out of the tab
 * order — focus never leaves the field. `autocompleteItems` (its own module)
 * is the single ordering shared by this rendering and the field's keyboard
 * handling.
 */
import { Plus } from './icons';
import { Avatar } from './Avatar';
import { IconDisc } from './IconDisc';
import {
  AUTOCOMPLETE_LABEL,
  autocompleteItems,
  autocompleteOptionId,
  type AutocompletePlayer,
} from './autocompleteItems';
import styles from './Autocomplete.module.css';

export type { AutocompletePlayer } from './autocompleteItems';

export interface AutocompleteProps {
  query: string;
  players: ReadonlyArray<AutocompletePlayer>;
  onSelect: (player: AutocompletePlayer) => void;
  /** When provided, a create-on-the-fly row is offered for novel names. */
  onCreate?: (name: string) => void;
  /** Listbox id, so the field can reference it (controls / activedescendant). */
  id?: string;
  /** Index of the keyboard-active item; -1 (default) for none. */
  activeIndex?: number;
  className?: string;
}

export function Autocomplete({
  query,
  players,
  onSelect,
  onCreate,
  id,
  activeIndex = -1,
  className,
}: AutocompleteProps) {
  const items = autocompleteItems(query, players, Boolean(onCreate));

  return (
    <div
      className={[styles.popover, className].filter(Boolean).join(' ')}
      role="listbox"
      id={id}
      aria-label={AUTOCOMPLETE_LABEL}
    >
      {items.map((item, index) => {
        const optionProps = {
          type: 'button' as const,
          role: 'option' as const,
          id: id ? autocompleteOptionId(id, index) : undefined,
          'aria-selected': index === activeIndex,
          tabIndex: -1,
        };
        if (item.kind === 'player') {
          const { player } = item;
          return (
            <button
              key={player.id}
              {...optionProps}
              className={styles.row}
              onClick={() => onSelect(player)}
            >
              <Avatar
                name={player.name}
                color={player.color ?? 'coral'}
                size={36}
              />
              <span className={styles.name}>{player.name}</span>
            </button>
          );
        }
        return (
          <button
            key="create"
            {...optionProps}
            className={[styles.row, styles.create].join(' ')}
            onClick={() => onCreate?.(item.name)}
          >
            <IconDisc size={36}>
              <Plus size={20} />
            </IconDisc>
            <span className={styles.createText}>
              <span className={styles.name}>Créer « {item.name} »</span>
              <span className={styles.subline}>Nouveau joueur</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
