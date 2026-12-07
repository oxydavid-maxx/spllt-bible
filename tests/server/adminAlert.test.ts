import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAdminAlert, devotionalRejectedText } from '../../server/adminAlert';
import { createDevotionalWatch, devotionalMissingToday } from '../../server/devotionalWatch';
import { createDatabase } from '../../server/db';

describe('telling the admins when a day\'s 靈修 did not arrive (2026-12-07)', () => {
  let dir: string | null = null;
  afterEach(() => { if (dir) rmSync(dir, { recursive: true, force: true }); dir = null; });

  it('says which day and why in the words of the alert', () => {
    expect(devotionalRejectedText({ reason: 'NO_SONG', date: '2026-12-07' })).toEqual({ title: '12/7 靈修沒收進 App', body: '沒有 YouTube 詩歌連結。原文已存在後台 .rejected 資料夾。' });
    expect(devotionalRejectedText({ reason: 'DATE_LINE', date: null }).title).toBe('靈修沒收進 App');
  });

  it('pushes only to the configured admins\' devices', async () => {
    const database = createDatabase({ filename: ':memory:', members: [{ id: 'admin', displayName: '甲', groupId: 'G' }, { id: 'other', displayName: '乙', groupId: 'G' }] });
    const insert = database.db.prepare('INSERT INTO device_delivery_tokens (installation_id, member_id, token, platform, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)');
    insert.run('i1', 'admin', 'tA', 'ANDROID', 'x', 'x'); insert.run('i2', 'admin', 'tI', 'IOS', 'x', 'x'); insert.run('i3', 'other', 'tO', 'ANDROID', 'x', 'x');
    const android = vi.fn(async () => undefined);
    const ios = vi.fn(async () => undefined);
    const alert = createAdminAlert({ db: database.db, adminMemberIds: () => ['admin'], senders: { android, ios }, log: () => undefined });
    expect(await alert({ title: 't', body: 'b', key: 'k' })).toEqual({ sent: 2, failed: 0 });
    expect(android).toHaveBeenCalledWith('tA', { title: 't', body: 'b', collapseKey: 'k' });
    expect(ios).toHaveBeenCalledTimes(1);
    database.close();
  });

  it('checks at 08:00 Taipei, Monday to Saturday, once a day', async () => {
    dir = mkdtempSync(join(tmpdir(), 'qm-watch-'));
    // 2026-12-07 is a Monday; 07:59 Taipei is 23:59 UTC the day before.
    expect(devotionalMissingToday(dir, new Date('2026-12-06T23:59:00Z'))).toBeNull();
    expect(devotionalMissingToday(dir, new Date('2026-12-07T00:00:00Z'))).toBe('2026-12-07');
    expect(devotionalMissingToday(dir, new Date('2026-12-06T02:00:00Z'))).toBeNull(); // Sunday
    const alert = vi.fn(async () => ({ sent: 1, failed: 0 }));
    let now = new Date('2026-12-07T00:05:00Z');
    const watch = createDevotionalWatch({ devotionalDir: dir, alert, now: () => now });
    expect(await watch.tick()).toBe('2026-12-07');
    expect(await watch.tick()).toBeNull();
    expect(alert).toHaveBeenCalledWith({ title: '12/7 靈修 08:00 還沒進 App', body: expect.any(String), key: 'devotional-missing:2026-12-07' });
    // A restart the same morning remembers it already told.
    expect(await createDevotionalWatch({ devotionalDir: dir, alert, now: () => now }).tick()).toBeNull();
    expect(alert).toHaveBeenCalledTimes(1);
    writeFileSync(join(dir, '20261208.txt'), 'x');
    now = new Date('2026-12-08T00:05:00Z');
    expect(await watch.tick()).toBeNull();
  });
});
