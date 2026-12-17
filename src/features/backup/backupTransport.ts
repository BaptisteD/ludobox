import { serializeBackup, type BackupSnapshot } from '../../domain/backupFile';
import { backupFileName } from './backupDates';

export interface BackupTransport {
  canShare: (file: File) => boolean;
  share: (file: File) => Promise<void>;
  download: (file: File) => void;
}

export type DeliveryResult = 'shared' | 'downloaded' | 'cancelled';

export function buildBackupFile(
  snapshot: BackupSnapshot,
  exportedAt: Date,
): File {
  return new File(
    [serializeBackup(snapshot, exportedAt)],
    backupFileName(exportedAt),
    { type: 'application/json' },
  );
}

/**
 * À appeler dans le geste de l'utilisateur (tap) : la feuille de partage
 * l'exige. Une annulation (AbortError) ne change rien ; toute autre erreur de
 * partage se replie sur le téléchargement.
 */
export async function deliverBackup(
  file: File,
  transport: BackupTransport = browserTransport(),
): Promise<DeliveryResult> {
  if (!transport.canShare(file)) {
    transport.download(file);
    return 'downloaded';
  }
  try {
    await transport.share(file);
    return 'shared';
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return 'cancelled';
    }
    transport.download(file);
    return 'downloaded';
  }
}

let downloadOnly = false;

export function browserTransport(): BackupTransport {
  return {
    canShare: (file) =>
      !downloadOnly &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] }),
    share: (file) =>
      navigator.share({ files: [file], title: 'Sauvegarde Ludobox' }),
    download: (file) => {
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.name;
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    },
  };
}

/** Couture de test (Playwright) : force le repli téléchargement. */
export function forceDownloadTransport(): void {
  downloadOnly = true;
}
