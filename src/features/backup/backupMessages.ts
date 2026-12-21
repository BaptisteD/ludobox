import type { BackupErrorCode } from '@/domain/backupFile';

const MESSAGES: Record<BackupErrorCode, string> = {
  INVALID_FORMAT: 'Ce fichier n’est pas une sauvegarde Ludobox.',
  UNSUPPORTED_VERSION:
    'Cette sauvegarde vient d’une version plus récente de Ludobox.',
  CORRUPT: 'Cette sauvegarde est incomplète ou abîmée.',
};

export function backupErrorMessage(code: BackupErrorCode): string {
  return MESSAGES[code];
}

export const RESTORE_FAILED_MESSAGE =
  'La restauration n’a pas abouti. Rien n’a été modifié.';

export const BACKUP_LOAD_FAILED_MESSAGE =
  'Impossible de lire les données de l’app.';

export const BACKUP_MARK_FAILED_MESSAGE =
  'Le fichier a été créé, mais la date de sauvegarde n’a pas pu être enregistrée.';

export const BACKUP_DELIVERY_FAILED_MESSAGE =
  'Le fichier de sauvegarde n’a pas pu être créé.';
