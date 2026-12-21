/**
 * Backup status chip. Coral = "pas encore à l’abri", teal = "tout est à l’abri".
 * Always icon + text — never color alone (DESIGN.md §Semantic).
 */
import type { ReactNode } from 'react';
import styles from './StatusChip.module.css';

export interface StatusChipProps {
  tone: 'coral' | 'teal';
  icon: ReactNode;
  label: string;
  className?: string;
}

export function StatusChip({ tone, icon, label, className }: StatusChipProps) {
  return (
    <span
      className={[styles.chip, styles[tone], className]
        .filter(Boolean)
        .join(' ')}
    >
      {icon}
      {label}
    </span>
  );
}
