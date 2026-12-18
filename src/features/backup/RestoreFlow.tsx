/**
 * « Restaurer depuis un fichier » — the whole interaction: a hidden file input
 * opened through the `open()` handle, the file read and validated, a calm
 * alert when it is rejected, and a confirmation sheet (date + counters) before
 * the atomic restore replaces everything.
 */
import {
  useImperativeHandle,
  useRef,
  useState,
  type ChangeEvent,
  type Ref,
} from 'react';
import { parseBackup, type Backup } from '@/domain/backupFile';
import { backupRepository } from '@/db/backupRepository';
import { BottomSheet, Counters, FolderRestore, Info } from '@/ui';
import { formatBackupFileDate } from './backupDates';
import { backupErrorMessage, RESTORE_FAILED_MESSAGE } from './backupMessages';
import styles from './RestoreFlow.module.css';

export interface RestoreFlowHandle {
  open: () => void;
}

export interface RestoreFlowProps {
  ref?: Ref<RestoreFlowHandle>;
  onRestored: () => void;
  restore?: (backup: Backup) => Promise<void>;
}

function readText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

export function RestoreFlow({
  ref,
  onRestored,
  restore = backupRepository.restoreAll,
}: RestoreFlowProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<Backup | null>(null);
  const busy = useRef(false);

  useImperativeHandle(ref, () => ({
    open: () => {
      const el = inputRef.current;
      if (!el) return;
      // Reset so choosing the same file twice still fires `change`.
      el.value = '';
      el.click();
    },
  }));

  async function onChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPending(null);
    setError(null);
    let text: string;
    try {
      text = await readText(file);
    } catch {
      setError(backupErrorMessage('CORRUPT'));
      return;
    }
    const result = parseBackup(text);
    if (result.ok) setPending(result.backup);
    else setError(backupErrorMessage(result.code));
  }

  async function confirm() {
    if (!pending || busy.current) return;
    busy.current = true;
    try {
      await restore(pending);
    } catch {
      setPending(null);
      setError(RESTORE_FAILED_MESSAGE);
      return;
    } finally {
      busy.current = false;
    }
    setPending(null);
    onRestored();
  }

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept=".json,application/json"
        hidden
        data-testid="restore-file-input"
        onChange={onChange}
      />
      {error && (
        <p role="alert" className={styles.error}>
          <Info size={18} />
          {error}
        </p>
      )}
      <BottomSheet
        open={pending !== null}
        icon={<FolderRestore size={30} />}
        title="Restaurer cette sauvegarde ?"
        actionLabel="Restaurer"
        onAction={confirm}
        onCancel={() => setPending(null)}
        body={
          pending && (
            <>
              <p className={styles.date}>
                Sauvegarde du {formatBackupFileDate(pending.exportedAt)}
              </p>
              <Counters
                items={[
                  { value: pending.data.games.length, label: 'Jeux' },
                  { value: pending.data.players.length, label: 'Joueurs' },
                  { value: pending.data.plays.length, label: 'Parties' },
                ]}
              />
              <p className={styles.warning}>
                <Info size={18} className={styles.warningIcon} />
                Tout ce qui est dans l’app aujourd’hui sera remplacé par ce
                contenu.
              </p>
            </>
          )
        }
      />
    </>
  );
}
