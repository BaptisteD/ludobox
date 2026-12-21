/**
 * Backup file format: how a snapshot of the four data tables becomes text,
 * and how text is validated back into a snapshot (or rejected with a typed
 * error code).
 *
 * Pure and framework-free: no database, no UI. The envelope carries `counts`
 * as informational metadata only — counters are never trusted on read, they
 * are recomputed from the data. Records are rebuilt field by field so unknown
 * keys never leak into the app, and referential integrity is checked so a
 * restore can never leave dangling references.
 */
import type {
  CoopResult,
  Game,
  GameType,
  Participation,
  Play,
  Player,
  PlayerStatus,
} from './types';

export const BACKUP_FORMAT = 'ludobox-backup';
export const BACKUP_VERSION = 1;

export interface BackupSnapshot {
  games: Game[];
  players: Player[];
  plays: Play[];
  participations: Participation[];
}

export interface Backup {
  exportedAt: Date;
  data: BackupSnapshot;
}

export type BackupErrorCode =
  | 'INVALID_FORMAT'
  | 'UNSUPPORTED_VERSION'
  | 'CORRUPT';

export type ParseBackupResult =
  | { ok: true; backup: Backup }
  | { ok: false; code: BackupErrorCode };

export function serializeBackup(
  snapshot: BackupSnapshot,
  exportedAt: Date,
): string {
  return JSON.stringify(
    {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt: exportedAt.toISOString(),
      counts: {
        games: snapshot.games.length,
        players: snapshot.players.length,
        plays: snapshot.plays.length,
        participations: snapshot.participations.length,
      },
      data: snapshot,
    },
    null,
    2,
  );
}

/** Thrown internally on any structural violation; mapped to `CORRUPT`. */
class CorruptError extends Error {}

function fail(): never {
  throw new CorruptError();
}

type Raw = Record<string, unknown>;

function isObject(value: unknown): value is Raw {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function str(value: unknown): string {
  return typeof value === 'string' && value !== '' ? value : fail();
}

function optNumber(value: unknown): number | undefined {
  if (value === undefined) return undefined;
  return typeof value === 'number' && Number.isFinite(value) ? value : fail();
}

function date(value: unknown): Date {
  if (typeof value !== 'string') return fail();
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? fail() : d;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T {
  return allowed.find((a) => a === value) ?? fail();
}

/** Rebuild every record of a table, enforcing unique ids. */
function table<T extends { id: string }>(
  rows: unknown,
  rebuild: (raw: Raw) => T,
): T[] {
  if (!Array.isArray(rows)) return fail();
  const ids = new Set<string>();
  return rows.map((row) => {
    if (!isObject(row)) return fail();
    const record = rebuild(row);
    if (ids.has(record.id)) return fail();
    ids.add(record.id);
    return record;
  });
}

function rebuildGame(raw: Raw): Game {
  const minPlayers = optNumber(raw.minPlayers);
  const maxPlayers = optNumber(raw.maxPlayers);
  const durationMin = optNumber(raw.durationMin);
  return {
    id: str(raw.id),
    name: str(raw.name),
    type: oneOf<GameType>(raw.type, ['competitive', 'cooperative']),
    ...(minPlayers !== undefined ? { minPlayers } : {}),
    ...(maxPlayers !== undefined ? { maxPlayers } : {}),
    ...(durationMin !== undefined ? { durationMin } : {}),
  };
}

function rebuildPlayer(raw: Raw): Player {
  return {
    id: str(raw.id),
    name: str(raw.name),
    status: oneOf<PlayerStatus>(raw.status, ['active', 'archived']),
  };
}

function rebuildPlay(raw: Raw): Play {
  const note = raw.note === undefined ? undefined : str(raw.note);
  const coopResult =
    raw.coopResult === undefined
      ? undefined
      : oneOf<CoopResult>(raw.coopResult, ['success', 'failure']);
  return {
    id: str(raw.id),
    gameId: str(raw.gameId),
    playedAt: date(raw.playedAt),
    createdAt: date(raw.createdAt),
    ...(note !== undefined ? { note } : {}),
    ...(coopResult !== undefined ? { coopResult } : {}),
  };
}

function rebuildParticipation(raw: Raw): Participation {
  const score = raw.score === null ? null : optNumber(raw.score);
  if (score === undefined || typeof raw.isWinner !== 'boolean') return fail();
  return {
    id: str(raw.id),
    playId: str(raw.playId),
    playerId: str(raw.playerId),
    score,
    isWinner: raw.isWinner,
  };
}

function rebuildSnapshot(data: unknown): BackupSnapshot {
  if (!isObject(data)) return fail();
  const snapshot: BackupSnapshot = {
    games: table(data.games, rebuildGame),
    players: table(data.players, rebuildPlayer),
    plays: table(data.plays, rebuildPlay),
    participations: table(data.participations, rebuildParticipation),
  };
  const gameIds = new Set(snapshot.games.map((g) => g.id));
  const playerIds = new Set(snapshot.players.map((p) => p.id));
  const playIds = new Set(snapshot.plays.map((p) => p.id));
  if (snapshot.plays.some((p) => !gameIds.has(p.gameId))) fail();
  if (
    snapshot.participations.some(
      (pa) => !playIds.has(pa.playId) || !playerIds.has(pa.playerId),
    )
  ) {
    fail();
  }
  return snapshot;
}

export function parseBackup(text: string): ParseBackupResult {
  let json: unknown;
  try {
    json = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
  } catch {
    return { ok: false, code: 'INVALID_FORMAT' };
  }
  if (!isObject(json) || json.format !== BACKUP_FORMAT) {
    return { ok: false, code: 'INVALID_FORMAT' };
  }
  const { version } = json;
  if (typeof version !== 'number' || version > BACKUP_VERSION) {
    return { ok: false, code: 'UNSUPPORTED_VERSION' };
  }
  if (version !== BACKUP_VERSION) return { ok: false, code: 'CORRUPT' };

  try {
    return {
      ok: true,
      backup: {
        exportedAt: date(json.exportedAt),
        data: rebuildSnapshot(json.data),
      },
    };
  } catch (error) {
    if (error instanceof CorruptError) return { ok: false, code: 'CORRUPT' };
    throw error;
  }
}
