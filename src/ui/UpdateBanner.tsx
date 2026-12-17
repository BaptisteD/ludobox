/**
 * "Nouvelle version disponible" banner — shown when a new service worker is
 * waiting. Pure presentation: the host wires `onReload` (apply the update) and
 * `onDismiss` (hide until the next update). A fixed callout floating just
 * above the bottom bar, announced politely to assistive tech. No animation.
 */
import { Cross } from './icons';
import styles from './UpdateBanner.module.css';

export interface UpdateBannerProps {
  onReload: () => void;
  onDismiss: () => void;
  className?: string;
}

export function UpdateBanner({
  onReload,
  onDismiss,
  className,
}: UpdateBannerProps) {
  const classes = className ? `${styles.banner} ${className}` : styles.banner;
  return (
    <div role="status" aria-live="polite" className={classes}>
      <span className={styles.title}>Nouvelle version disponible</span>
      <button type="button" className={styles.reload} onClick={onReload}>
        Recharger
      </button>
      <button
        type="button"
        className={styles.dismiss}
        aria-label="Ignorer"
        onClick={onDismiss}
      >
        <Cross size={20} />
      </button>
    </div>
  );
}
