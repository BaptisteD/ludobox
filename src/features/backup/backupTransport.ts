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
    if ((error as { name?: string } | null)?.name === 'AbortError') {
      return 'cancelled';
    }
    transport.download(file);
    return 'downloaded';
  }
}

let downloadOnly = false;

/** Laisse au navigateur le temps de lire l'URL blob avant de la libérer. */
const REVOKE_DELAY_MS = 1000;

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
      // Révocation différée : Firefox lit l'URL blob après le clic, de façon
      // asynchrone ; la révoquer sur le même tick fait échouer le téléchargement.
      setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
    },
  };
}

/** Couture de test (Playwright) : force le repli téléchargement. */
export function forceDownloadTransport(): void {
  downloadOnly = true;
}
