/**
 * Secondary action — white pill-rect with the thin outline and NO shadow, so
 * it never competes with the coral CTA (DESIGN.md §Components).
 */
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import styles from './SecondaryButton.module.css';

export interface SecondaryButtonProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'children'
> {
  label: string;
  /** Optional leading icon (e.g. <FolderRestore/>). */
  icon?: ReactNode;
}

export function SecondaryButton({
  label,
  icon,
  type = 'button',
  className,
  ...rest
}: SecondaryButtonProps) {
  return (
    <button
      type={type}
      className={[styles.button, className].filter(Boolean).join(' ')}
      {...rest}
    >
      {icon ? <span className={styles.icon}>{icon}</span> : null}
      {label}
    </button>
  );
}
