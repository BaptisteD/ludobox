/**
 * A round white icon button for a screen header (e.g. the backup entry point on
 * Collection). The accessible name comes from `label`; the optional coral dot
 * is decorative — it only repeats what the label already says.
 */
import type { ReactNode } from 'react';
import styles from './HeaderIconButton.module.css';

export interface HeaderIconButtonProps {
  label: string;
  icon: ReactNode;
  /** Shows a small coral dot (e.g. unsaved plays). Decorative. */
  badge?: boolean;
  onClick: () => void;
  className?: string;
}

export function HeaderIconButton({
  label,
  icon,
  badge = false,
  onClick,
  className,
}: HeaderIconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      className={[styles.button, className].filter(Boolean).join(' ')}
      onClick={onClick}
    >
      {icon}
      {badge ? (
        <span data-badge="" aria-hidden="true" className={styles.badge} />
      ) : null}
    </button>
  );
}
