/**
 * « Sauvegarde » — when the last backup happened, how many plays it does not
 * cover yet, the one big « Sauvegarder maintenant » button and the « Restaurer »
 * entry point. The snapshot is read at mount (not on tap) so the share sheet is
 * opened synchronously from the user's gesture — iOS refuses it after an await.
 */
import { useEffect, useRef, useState } from 'react';
import { BackHeader } from '@/app/BackHeader';
import { useNavigation } from '@/app/navigation/useNavigation';
import { backupRepository } from '@/db/backupRepository';
import type { BackupSnapshot } from '@/domain/backupFile';
import {
  Button,
  Check,
  FolderRestore,
  Info,
  SecondaryButton,
  Share,
  StatusChip,
} from '@/ui';
import {
  BACKUP_DELIVERY_FAILED_MESSAGE,
  BACKUP_LOAD_FAILED_MESSAGE,
  BACKUP_MARK_FAILED_MESSAGE,
} from './backupMessages';
import { loadBackupStatus, type BackupStatus } from './backupData';
import { backupScreenState } from './backupStatus';
import {
  browserTransport,
  buildBackupFile,
  deliverBackup,
  type BackupTransport,
  type DeliveryResult,
} from './backupTransport';
import { RestoreFlow, type RestoreFlowHandle } from './RestoreFlow';
import styles from './BackupScreen.module.css';

export interface BackupScreenProps {
  transport?: BackupTransport;
  now?: () => Date;
}

const defaultNow = () => new Date();

export function BackupScreen({
  transport = browserTransport(),
  now = defaultNow,
}: BackupScreenProps) {
  const { pop, resetToRoot } = useNavigation();
  const [status, setStatus] = useState<BackupStatus | null>(null);
  const [snapshot, setSnapshot] = useState<BackupSnapshot | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const restoreRef = useRef<RestoreFlowHandle>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([loadBackupStatus(), backupRepository.readAll()]).then(
      ([nextStatus, nextSnapshot]) => {
        if (cancelled) return;
        setStatus(nextStatus);
        setSnapshot(nextSnapshot);
        setError(null);
      },
      () => {
        if (!cancelled) setError(BACKUP_LOAD_FAILED_MESSAGE);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [reloadNonce]);

  const view = status ? backupScreenState(status, now()) : null;

  // No `await` before `deliverBackup`: the share sheet needs the tap's stack.
  async function save() {
    if (!snapshot || saving) return;
    setSaving(true);
    try {
      const exportedAt = now();
      let result: DeliveryResult;
      try {
        const file = buildBackupFile(snapshot, exportedAt);
        result = await deliverBackup(file, transport);
      } catch {
        setError(BACKUP_DELIVERY_FAILED_MESSAGE);
        return;
      }
      if (result !== 'cancelled') {
        try {
          await backupRepository.markBackedUp(exportedAt);
        } catch {
          setError(BACKUP_MARK_FAILED_MESSAGE);
          return;
        }
        setReloadNonce((n) => n + 1);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={styles.screen}>
      <BackHeader title="Sauvegarde" onBack={pop} />
      {error ? (
        <p role="alert" className={styles.error}>
          <Info size={18} />
          {error}
        </p>
      ) : null}
      {view ? (
        <div className={styles.content}>
          <section className={styles.section}>
            <h2 className={styles.label}>Dernière sauvegarde</h2>
            <p className={styles.headline}>{view.headline}</p>
            <p className={styles.subline}>{view.subline}</p>
            {view.chip ? (
              <StatusChip
                tone={view.chip.tone}
                icon={
                  view.chip.tone === 'teal' ? (
                    <Check size={14} />
                  ) : (
                    <Info size={14} />
                  )
                }
                label={view.chip.label}
              />
            ) : null}
          </section>

          <section className={styles.section}>
            <Button
              label="Sauvegarder maintenant"
              icon={<Share />}
              disabled={view.ctaDormant || snapshot === null || saving}
              onClick={save}
            />
            <p className={styles.help}>
              Crée un fichier avec tous tes jeux, joueurs et parties, puis ouvre
              le partage du téléphone : Fichiers, iCloud Drive, ou un mail à
              toi-même.
            </p>
          </section>

          <section className={styles.section}>
            <h2 className={styles.label}>Restaurer</h2>
            <SecondaryButton
              label="Restaurer depuis un fichier…"
              icon={<FolderRestore size={20} />}
              onClick={() => restoreRef.current?.open()}
            />
            <RestoreFlow ref={restoreRef} onRestored={resetToRoot} />
            <p className={styles.help}>
              Remplace tout le contenu de l’app par celui du fichier. Pour un
              nouveau téléphone, ou après une réinstallation.
            </p>
          </section>

          <p className={styles.footer}>{view.footer}</p>
        </div>
      ) : null}
    </div>
  );
}
