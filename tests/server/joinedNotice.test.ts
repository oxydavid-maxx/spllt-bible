import { describe, expect, it, vi } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { createJoinedNotice, joinedText, lastJoinedCheck } from '../../server/joinedNotice';

function base() {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE members (id TEXT PRIMARY KEY, display_name TEXT NOT NULL);
    CREATE TABLE identity_bindings (provider TEXT, subject TEXT, member_id TEXT, created_at TEXT);
    CREATE TABLE quiz_members (member_id TEXT PRIMARY KEY, small_group TEXT);`);
  const join = (id: string, at: string, group?: string, provider = 'google') => {
    db.prepare('INSERT OR IGNORE INTO members VALUES (?, ?)').run(id, `會友${id}`);
    db.prepare('INSERT INTO identity_bindings VALUES (?, ?, ?, ?)').run(provider, id, id, at);
    if (group) db.prepare('INSERT INTO quiz_members VALUES (?, ?)').run(id, group);
  };
  return { db, join };
}

describe('誰加入了, once a day', () => {
  it('counts from 20:00 to 20:00 Taipei', () => {
    expect(lastJoinedCheck(new Date('2026-12-25T11:59:59Z')).toISOString()).toBe('2026-12-24T12:00:00.000Z');
    expect(lastJoinedCheck(new Date('2026-12-25T12:00:00Z')).toISOString()).toBe('2026-12-25T12:00:00.000Z');
    expect(lastJoinedCheck(new Date('2026-12-25T17:00:00Z')).toISOString()).toBe('2026-12-25T12:00:00.000Z');
  });

  it('names each new member once, across restarts and a night off, and is silent when nobody joined', async () => {
    const { db, join } = base();
    const alert = vi.fn(async (_: { title: string; body: string; key: string }) => ({ sent: 1, failed: 0 }));
    let now = new Date('2026-12-25T12:01:00Z');
    join('old', '2026-12-01T00:00:00.000Z');
    join('a', String(Date.parse('2026-12-25T01:00:00Z')) + '.0', '豐盛小組'); // as a Google sign-in is stored
    join('late', '2026-12-25T12:00:30.000Z');
    join('old', '2026-12-25T02:00:00.000Z', undefined, 'apple'); // a second account, not a new member
    const make = () => createJoinedNotice({ db, alert, now: () => now });
    expect(await make().tick()).toBe(1);
    expect(alert).toHaveBeenLastCalledWith({ title: '今天有 1 人加入竹科聖經', body: '會友a (豐盛小組)', key: 'joined:2026-12-25' });
    expect(await make().tick()).toBe(0);
    now = new Date('2026-12-27T13:00:00Z'); // the server was off on the 26th
    expect(await make().tick()).toBe(1);
    expect(alert.mock.lastCall?.[0].body).toBe('會友late');
    now = new Date('2026-12-28T13:00:00Z');
    expect(await make().tick()).toBe(0);
    expect(alert).toHaveBeenCalledTimes(2);
    db.close();
  });

  it('shortens a long list', () => {
    const people = Array.from({ length: 8 }, (_, i) => ({ name: `甲${i}`, group: null }));
    expect(joinedText(people)).toEqual({ title: '今天有 8 人加入竹科聖經', body: '甲0、甲1、甲2、甲3、甲4、甲5，還有 2 人' });
  });
});
