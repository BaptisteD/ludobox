import { describe, expect, it } from 'vitest';
import {
  type BackupSnapshot,
  parseBackup,
  serializeBackup,
} from './backupFile';

const snapshot: BackupSnapshot = {
  games: [
    {
      id: 'g1',
      name: 'Catan',
      type: 'competitive',
      minPlayers: 3,
      maxPlayers: 4,
      durationMin: 90,
    },
  ],
  players: [
    { id: 'p1', name: 'Alice', status: 'active' },
    { id: 'p2', name: 'Bob', status: 'archived' },
  ],
  plays: [
    {
      id: 'pl1',
      gameId: 'g1',
      playedAt: new Date('2026-10-01T18:00:00.000Z'),
      createdAt: new Date('2026-10-01T21:30:00.000Z'),
      note: 'Belle partie',
      coopResult: 'success',
    },
    {
      id: 'pl2',
      gameId: 'g1',
      playedAt: new Date('2026-10-02T18:00:00.000Z'),
      createdAt: new Date('2026-10-02T21:30:00.000Z'),
    },
  ],
  participations: [
    { id: 'pa1', playId: 'pl1', playerId: 'p1', score: 10, isWinner: true },
    { id: 'pa2', playId: 'pl1', playerId: 'p2', score: null, isWinner: false },
    { id: 'pa3', playId: 'pl2', playerId: 'p1', score: null, isWinner: true },
  ],
};

const at = new Date('2026-10-29T20:14:03.000Z');
const valid = serializeBackup(snapshot, at);

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Parse `valid`, let `mutate` break it, and re-serialize to text. */
function broken(mutate: (json: Json) => void): string {
  const json = JSON.parse(valid);
  mutate(json);
  return JSON.stringify(json);
}

describe('serializeBackup / parseBackup', () => {
  it('round-trips exactly, dates included', () => {
    expect(parseBackup(valid)).toEqual({
      ok: true,
      backup: { exportedAt: at, data: snapshot },
    });
  });

  it('writes the envelope: format, version, exportedAt, counts', () => {
    expect(JSON.parse(valid)).toMatchObject({
      format: 'ludobox-backup',
      version: 1,
      exportedAt: '2026-10-29T20:14:03.000Z',
      counts: { games: 1, players: 2, plays: 2, participations: 3 },
    });
  });

  it('accepts a leading BOM', () => {
    expect(parseBackup('﻿' + valid).ok).toBe(true);
  });

  it('accepts records with only the required fields and score: null', () => {
    const minimal: BackupSnapshot = {
      games: [{ id: 'g', name: 'Pandemic', type: 'cooperative' }],
      players: [{ id: 'p', name: 'Zoé', status: 'active' }],
      plays: [
        {
          id: 'pl',
          gameId: 'g',
          playedAt: new Date('2026-01-01T00:00:00.000Z'),
          createdAt: new Date('2026-01-01T00:00:00.000Z'),
        },
      ],
      participations: [
        { id: 'pa', playId: 'pl', playerId: 'p', score: null, isWinner: false },
      ],
    };
    expect(parseBackup(serializeBackup(minimal, at))).toEqual({
      ok: true,
      backup: { exportedAt: at, data: minimal },
    });
  });

  it.each(['not json', '{"format":"other","version":1}', '[]', 'null'])(
    'INVALID_FORMAT for %s',
    (text) => {
      expect(parseBackup(text)).toEqual({ ok: false, code: 'INVALID_FORMAT' });
    },
  );

  it.each([{ version: 2 }, { version: undefined }, { version: '1' }])(
    'UNSUPPORTED_VERSION when version is %j',
    ({ version }) => {
      const text = broken((j) => {
        j.version = version;
      });
      expect(parseBackup(text)).toEqual({
        ok: false,
        code: 'UNSUPPORTED_VERSION',
      });
    },
  );

  it('CORRUPT when version is a number below the supported one', () => {
    const text = broken((j) => {
      j.version = 0;
    });
    expect(parseBackup(text)).toEqual({ ok: false, code: 'CORRUPT' });
  });

  it('CORRUPT when exportedAt is not a parseable date', () => {
    const text = broken((j) => {
      j.exportedAt = 'hier';
    });
    expect(parseBackup(text)).toEqual({ ok: false, code: 'CORRUPT' });
  });

  it.each<[string, (j: Json) => void]>([
    ['data.plays missing', (j) => delete j.data.plays],
    ['game without name', (j) => delete j.data.games[0].name],
    ['player status "gone"', (j) => (j.data.players[0].status = 'gone')],
    ['play createdAt "hier"', (j) => (j.data.plays[0].createdAt = 'hier')],
    [
      'participation score "10"',
      (j) => (j.data.participations[0].score = '10'),
    ],
    [
      'participation isWinner missing',
      (j) => delete j.data.participations[0].isWinner,
    ],
    ['empty id', (j) => (j.data.games[0].id = '')],
    ['non-numeric minPlayers', (j) => (j.data.games[0].minPlayers = 'x')],
    ['bad coopResult', (j) => (j.data.plays[0].coopResult = 'maybe')],
  ])('CORRUPT: %s', (_label, mutate) => {
    expect(parseBackup(broken(mutate))).toEqual({ ok: false, code: 'CORRUPT' });
  });

  it.each<[string, (j: Json) => void]>([
    [
      'participation → unknown play',
      (j) => (j.data.participations[0].playId = 'x'),
    ],
    [
      'participation → unknown player',
      (j) => (j.data.participations[0].playerId = 'x'),
    ],
    ['play → unknown game', (j) => (j.data.plays[0].gameId = 'x')],
  ])('CORRUPT on a broken reference (%s)', (_label, mutate) => {
    expect(parseBackup(broken(mutate))).toEqual({ ok: false, code: 'CORRUPT' });
  });

  it('CORRUPT on a duplicate id within a table', () => {
    const text = broken((j) => {
      j.data.players[1].id = j.data.players[0].id;
    });
    expect(parseBackup(text)).toEqual({ ok: false, code: 'CORRUPT' });
  });

  it('drops unknown keys instead of carrying them into the app', () => {
    const text = broken((j) => {
      j.data.games[0].extra = 1;
    });
    const res = parseBackup(text);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.backup.data.games[0]).not.toHaveProperty('extra');
  });
});
