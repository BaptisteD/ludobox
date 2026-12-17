/**
 * A quiet secondary escape under a form's CTA — a text link, never a second
 * filled button (DESIGN.md §Button hierarchy). Shared by the game and play
 * forms; each wires its own back/abandon flow via `onClick`.
 */
import type { ReactNode } from 'react';
import styles from './CancelLink.module.css';

export interface CancelLinkProps {
  onClick: () => void;
  /** Defaults to "Annuler". */
  label?: string;
  /** Optional leading glyph (decorative unless it carries a title). */
  icon?: ReactNode;
}

export function CancelLink({
  onClick,
  label = 'Annuler',
  icon,
}: CancelLinkProps) {
  return (
    <button type="button" className={styles.cancel} onClick={onClick}>
      {icon ? <span className={styles.icon}>{icon}</span> : null}
      {label}
    </button>
  );
}
