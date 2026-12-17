/**
 * Callout shown at the top of the Collection when plays are not covered by a
 * backup. Presentational: the copy comes from `reminderCopy`; whether to show
 * it and how the snooze is persisted are the caller's decisions.
 */
import { IconDisc } from '@/ui/IconDisc';
import { Cross, Share } from '@/ui/icons';
import { reminderCopy } from './backupStatus';
import styles from './BackupReminder.module.css';

export interface BackupReminderProps {
  lastBackupAt: Date | null;
  unsavedCount: number;
  /** Injectable clock for the relative date; defaults to the current time. */
  now?: Date;
  onOpen: () => void;
  onSnooze: () => void;
}

export function BackupReminder({
  lastBackupAt,
  unsavedCount,
  now,
  onOpen,
  onSnooze,
}: BackupReminderProps) {
  const { title, subline } = reminderCopy(
    { lastBackupAt, unsavedCount },
    now ?? new Date(),
  );
  return (
    <div className={styles.callout}>
      <button type="button" className={styles.main} onClick={onOpen}>
        <IconDisc size={36}>
          <Share size={18} />
        </IconDisc>
        <span className={styles.text}>
          <span className={styles.title}>{title}</span>
          <span className={styles.subline}>{subline}</span>
          <span className={styles.action}>Sauvegarder</span>
        </span>
      </button>
      <button
        type="button"
        aria-label="Me le rappeler plus tard"
        className={styles.close}
        onClick={onSnooze}
      >
        <Cross size={18} />
      </button>
    </div>
  );
}
