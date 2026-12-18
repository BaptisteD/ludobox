import Dexie from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import { LudoboxDB } from './db';

const name = `test-${crypto.randomUUID()}`;
afterEach(() => Dexie.delete(name));

describe('LudoboxDB schema v2', () => {
  it('upgrades a v1 database in place: data kept, settings table added', async () => {
    const v1 = new Dexie(name);
    v1.version(1).stores({
      games: 'id',
      players: 'id, status',
      plays: 'id, gameId',
      participations: 'id, playId, playerId',
    });
    await v1
      .table('games')
      .add({ id: 'g1', name: 'Catan', type: 'competitive' });
    v1.close();

    const db = new LudoboxDB(name);
    expect(db.verno).toBe(2);
    expect(await db.games.get('g1')).toMatchObject({ name: 'Catan' });
    await db.settings.put({
      key: 'lastBackupAt',
      value: '2026-10-29T20:14:03.000Z',
    });
    expect((await db.settings.get('lastBackupAt'))?.value).toBe(
      '2026-10-29T20:14:03.000Z',
    );
    db.close();
  });
});
