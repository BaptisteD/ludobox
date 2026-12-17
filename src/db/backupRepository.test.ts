import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LudoboxDB } from './db';
import { createBackupRepository } from './backupRepository';
import { createGameRepository } from './gameRepository';
import { createPlayRepository } from './playRepository';
import { createPlayerRepository } from './playerRepository';
import type { Backup } from '@/domain/backupFile';

let db: LudoboxDB;
let backup: ReturnType<typeof createBackupRepository>;
let games: ReturnType<typeof createGameRepository>;
let plays: ReturnType<typeof createPlayRepository>;
let players: ReturnType<typeof createPlayerRepository>;

beforeEach(() => {
  db = new LudoboxDB(`test-${crypto.randomUUID()}`);
  backup = createBackupRepository(db);
  games = createGameRepository(db);
  plays = createPlayRepository(db);
  players = createPlayerRepository(db);
});

afterEach(async () => {
  await db.delete();
});

async function seedCatanWithOnePlay() {
  const game = await games.create({ name: 'Catan', type: 'competitive' });
  const alice = await players.create({ name: 'Alice' });
  const bob = await players.create({ name: 'Bob' });
  await players.archive(bob.id);
  await plays.create({
    gameId: game.id,
    participations: [
      { playerId: alice.id, isWinner: true, score: 10 },
      { playerId: bob.id, isWinner: false, score: 5 },
    ],
  });
  return { game, alice, bob };
}

const emptyData = { games: [], players: [], plays: [], participations: [] };

describe('backupRepository.readAll', () => {
  it('returns the four tables, archived players included', async () => {
    await seedCatanWithOnePlay();
    const snapshot = await backup.readAll();
    expect(snapshot.games).toHaveLength(1);
    expect(snapshot.players).toHaveLength(2);
    expect(snapshot.players.map((p) => p.status).sort()).toEqual([
      'active',
      'archived',
    ]);
    expect(snapshot.plays).toHaveLength(1);
    expect(snapshot.participations).toHaveLength(2);
  });

  it('never includes the settings', async () => {
    await backup.markBackedUp(new Date('2026-01-01T00:00:00.000Z'));
    const snapshot = await backup.readAll();
    expect(Object.keys(snapshot).sort()).toEqual([
      'games',
      'participations',
      'players',
      'plays',
    ]);
  });
});

describe('backupRepository.restoreAll', () => {
  it('replaces everything: previous rows are gone, file rows are in', async () => {
    await seedCatanWithOnePlay();
    await backup.restoreAll({
      exportedAt: new Date('2026-02-01T10:00:00.000Z'),
      data: {
        ...emptyData,
        games: [{ id: 'x', name: 'Azul', type: 'competitive' }],
      },
    });
    expect((await db.games.toArray()).map((g) => g.name)).toEqual(['Azul']);
    expect(await db.players.count()).toBe(0);
    expect(await db.plays.count()).toBe(0);
    expect(await db.participations.count()).toBe(0);
  });

  it('sets lastBackupAt to the file date and clears a pending snooze', async () => {
    await backup.snoozeReminder(new Date('2026-03-01T00:00:00.000Z'));
    const exportedAt = new Date('2026-02-01T10:00:00.000Z');
    await backup.restoreAll({ exportedAt, data: emptyData });
    expect(await backup.getLastBackupAt()).toEqual(exportedAt);
    expect(await backup.getReminderSnoozedUntil()).toBeNull();
  });

  it('is atomic: a write failure leaves the previous content intact', async () => {
    await seedCatanWithOnePlay();
    const before = await backup.readAll();
    const dup = { id: 'dup', playId: 'p', playerId: 'q', score: 1 };
    const broken: Backup = {
      exportedAt: new Date('2026-02-01T10:00:00.000Z'),
      data: {
        ...emptyData,
        games: [{ id: 'x', name: 'Azul', type: 'competitive' }],
        participations: [
          { ...dup, isWinner: true },
          { ...dup, isWinner: false },
        ],
      },
    };
    await expect(backup.restoreAll(broken)).rejects.toBeDefined();
    expect((await db.games.toArray()).map((g) => g.name)).toEqual(['Catan']);
    expect(await backup.readAll()).toEqual(before);
    expect(await backup.getLastBackupAt()).toBeNull();
  });
});

describe('backupRepository settings', () => {
  it('getLastBackupAt is null until markBackedUp, then round-trips the date', async () => {
    expect(await backup.getLastBackupAt()).toBeNull();
    const at = new Date('2026-04-05T12:30:00.000Z');
    await backup.markBackedUp(at);
    expect(await backup.getLastBackupAt()).toEqual(at);
  });

  it('markBackedUp clears the snooze; snoozeReminder round-trips', async () => {
    expect(await backup.getReminderSnoozedUntil()).toBeNull();
    const until = new Date('2026-05-01T08:00:00.000Z');
    await backup.snoozeReminder(until);
    expect(await backup.getReminderSnoozedUntil()).toEqual(until);
    await backup.markBackedUp(new Date('2026-04-05T12:30:00.000Z'));
    expect(await backup.getReminderSnoozedUntil()).toBeNull();
  });
});
