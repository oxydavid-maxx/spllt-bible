import { afterEach, describe, expect, it } from 'vitest';
import { createDatabase } from '../../server/db';
import { createApiHandler } from '../../server/routes';

// 改名字 (光佑 2026-12-14): 我的帳戶 改名字，六個月只能改一次。
const databases: Array<{ close(): void }> = [];
afterEach(() => databases.splice(0).forEach((db) => db.close()));

function setup() {
  const db = createDatabase({ members: ['tester', 'other'].map((id) => ({ id, displayName: `測試${id}`, groupId: 'g' })) });
  databases.push(db);
  let clock = new Date('2026-12-14T02:00:00Z');
  const api = createApiHandler({ db, fixtureToken: 'fixture', adminMemberIds: [], now: () => clock, quiz: { testerMemberIds: ['tester'], launched: false } });
  const call = (memberId: string, method: string, url: string, body?: unknown) => api({ method, url, headers: { authorization: 'Bearer fixture', 'x-qingmu-member-id': memberId, 'x-qingmu-quiz-2027': '1', 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { db, call, at: (iso: string) => { clock = new Date(iso); } };
}
type Setting = { identity: { name: string }; nameChangeFrom: string | null };

describe('改名字：六個月一次', () => {
  it('改了就換掉表單和 App 上的名字；六個月內再改回 409 和可以再改的日子；過了六個月可以再改', async () => {
    const f = setup();
    expect(((await f.call('tester', 'GET', '/api/me/quiz-identity')).body as Setting).nameChangeFrom).toBeNull();
    const saved = await f.call('tester', 'PUT', '/api/me/quiz-name', { name: ' 小名 ' });
    expect(saved.status).toBe(200);
    // Within a day of the change it may still be corrected, so the row offers 改.
    expect(saved.body as Setting).toMatchObject({ identity: { name: '小名' }, nameChangeFrom: null });
    expect((f.db.db.prepare('SELECT display_name FROM members WHERE id = ?').get('tester') as { display_name: string }).display_name).toBe('小名');
    // A typo is corrected the same day; the six months still count from the first change.
    f.at('2026-12-14T10:00:00Z');
    expect((await f.call('tester', 'PUT', '/api/me/quiz-name', { name: '小明' })).status).toBe(200);
    f.at('2026-12-15T03:00:00Z');
    const again = await f.call('tester', 'PUT', '/api/me/quiz-name', { name: '大明' });
    expect(again.status).toBe(409);
    expect(again.body).toMatchObject({ error: { code: 'NAME_CHANGE_TOO_SOON' }, nameChangeFrom: '2027-06-15' });
    // The same name again is no change.
    expect((await f.call('tester', 'PUT', '/api/me/quiz-name', { name: '小明' })).status).toBe(200);
    f.at('2027-06-15T02:00:00Z');
    expect((await f.call('tester', 'PUT', '/api/me/quiz-name', { name: '大明' })).status).toBe(200);
  });

  it('空白或太長的名字不收；沒有答題的人沒有這條路', async () => {
    const f = setup();
    expect((await f.call('tester', 'PUT', '/api/me/quiz-name', { name: '  ' })).status).toBe(400);
    expect((await f.call('tester', 'PUT', '/api/me/quiz-name', { name: 'x'.repeat(41) })).status).toBe(400);
    expect((await f.call('other', 'PUT', '/api/me/quiz-name', { name: '小明' })).status).toBe(404);
  });
});
