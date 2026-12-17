/**
 * Row of 2–3 big counters (e.g. Jeux / Joueurs / Parties): Baloo number over a
 * Hanken uppercase label, split by thin ink vertical dividers. Same card-less,
 * read-only treatment as StatSummary (DESIGN.md §Stat summary).
 */
import styles from './Counters.module.css';

export interface CountersProps {
  items: ReadonlyArray<{ value: number; label: string }>;
  className?: string;
}

export function Counters({ items, className }: CountersProps) {
  return (
    <div className={[styles.counters, className].filter(Boolean).join(' ')}>
      {items.map(({ value, label }) => (
        <div key={label} className={styles.item}>
          <span className={styles.number}>{value}</span>
          <span className={styles.label}>{label}</span>
        </div>
      ))}
    </div>
  );
}
