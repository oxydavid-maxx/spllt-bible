import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/services/clientInfo', () => ({ withClientHeaders: (fetchImpl: typeof fetch) => fetchImpl }));

import { createDatabase } from '../../server/db';
import { createApiHandler } from '../../server/routes';
import { applyQuizForm, markPosted } from '../../server/quizResponses';
import { replayJoin } from '../../server/quiz';
import { createQuizClient, QuizApiError } from '../../src/services/quizClient';
import { readingOnly } from '../../src/domain/quiz';

// The app's own client against the real request handler: what the 答題 chip, the 加入 screen and the 積分 page send,
// and what they read back. The church's form arrives as the owner's script sends it (tools/quiz/quiz-responses.gs).
const databases: Array<{ close(): void }> = [];
afterEach(() => databases.splice(0).forEach((db) => db.close()));

function setup() {
  const db = createDatabase({ members: ['tester', 'admin', 'other'].map((id) => ({ id, displayName: `測試${id}`, groupId: 'g' })) });
  databases.push(db);
  const api = createApiHandler({ db, fixtureToken: 'fixture', adminMemberIds: ['admin'], now: () => new Date('2026-12-08T02:00:00Z'),
    quiz: { testerMemberIds: ['tester', 'admin'], launched: false, inviteCode: 'test-only-code', inviteNeeded: true } });
  const clientFor = (memberId: string) => createQuizClient({
    baseUrl: 'https://backend.test', token: 'fixture', memberId,
    fetchImpl: (async (input: RequestInfo | URL, init?: RequestInit) => {
      const reply = await api({ method: init?.method ?? 'GET', url: String(input).replace('https://backend.test', ''), headers: { ...(init?.headers as Record<string, string>), 'x-qingmu-member-id': memberId }, body: typeof init?.body === 'string' ? init.body : undefined });
      return new Response(JSON.stringify(reply.body), { status: reply.status });
    }) as typeof fetch,
  });
  const url = 'https://docs.google.com/forms/d/e/form-of-the-day/';
  const form = (answers: Array<[string, string, number]>) => applyQuizForm(db.db, { formId: 'f', date: '2026-12-08', title: '12/8', publicUrl: url, prefillUrl: `${url}viewform?entry.1=__NAME__&entry.2=${encodeURIComponent('應許小組')}`, groups: ['應許小組', '晨光小組'],
    responses: answers.map(([name, group, score], index) => ({ id: String(index), name, group, score, maxScore: 10, at: '2026-12-08T01:00:00Z' })) }, true, new Date('2026-12-08T01:30:00Z'));
  const newcomer = () => replayJoin(db.db, 'tester', '2026-12-08T00:00:00Z');
  return { form, newcomer, post: () => markPosted(db.db, url, new Date('2026-12-08T01:00:00Z')), tester: clientFor('tester'), admin: clientFor('admin'), other: clientFor('other') };
}

describe('App → 後端 → 表單', () => {
  it('公布欄貼出連結才打開；名字和小組先填好；答完讀得到分數，積分頁加起來', async () => {
    const f = setup();
    f.form([]);
    expect(await f.tester.getLink('2026-12-08')).toMatchObject({ status: 'none', url: null });
    f.post();
    expect((await f.tester.saveGroup('應許小組')).identity).toEqual({ name: '測試tester', group: '應許小組' });
    const open = await f.tester.getLink('2026-12-08');
    expect([open.status, new URL(open.url!).searchParams.get('entry.1'), new URL(open.url!).searchParams.get('entry.2')]).toEqual(['open', '測試tester', '應許小組']);
    f.form([['測試tester', '應許小組', 9], ['沒有 App 的人', '應許小組', 7]]);
    expect(await f.tester.checkLink('2026-12-08')).toMatchObject({ status: 'answered', score: 9, maxScore: 10 });
    expect(await f.tester.getPoints('2026-12')).toMatchObject({ myPoints: 9, groupPoints: 16, days: { '2026-12-08': { status: 'answered', score: 9 } }, church: [{ date: '2026-12-08', people: 2 }] });
  });

  it('加入畫面的小組和我的帳戶同一份 (光佑 2026-12-13)；舊後端沒有這條路，App 用內建名單', async () => {
    const f = setup();
    f.form([]); f.post(); f.newcomer();
    const joinGroups = await f.tester.getJoinGroups();
    expect(joinGroups).toEqual((await f.admin.getIdentity()).groupOptions);
    expect(joinGroups!.length).toBeGreaterThan(0);
    const old = createQuizClient({ baseUrl: 'https://old.test', token: 'fixture', memberId: 'tester',
      fetchImpl: (async () => new Response(JSON.stringify({ error: { code: 'NOT_FOUND' } }), { status: 404 })) as typeof fetch });
    expect(await old.getJoinGroups()).toBeNull();
  });

  it('非測試者：App 讀到的是原來的三個分頁，答題的請求被拒絕', async () => {
    const f = setup();
    const access = await f.other.getAccess();
    expect(access).toEqual({ joinState: 'legacy', tabs: ['announcements', 'reader', 'progress'], quiz: false, previewUpdates: false, tester: false });
    await expect(f.other.getLink('2026-12-08')).rejects.toBeInstanceOf(QuizApiError);
  });

  it('新人開頭：沒填邀請碼只有讀經，填對之後三個分頁出現', async () => {
    const f = setup();
    f.newcomer();
    expect((await f.tester.getAccess()).joinState).toBe('pending');
    const reading = await f.tester.join('王小明', '應許', '');
    expect([reading.joinState, readingOnly(reading), reading.tabs]).toEqual(['reading', true, ['reader']]);
    await expect(f.tester.enterInviteCode('wrong')).rejects.toMatchObject({ code: 'INVITE_CODE_WRONG', status: 403 });
    const invited = await f.tester.enterInviteCode('test-only-code');
    expect([invited.joinState, readingOnly(invited), invited.tabs]).toEqual(['invited', false, ['announcements', 'reader', 'quiz', 'progress']]);
  });

  it('管理者從 App 讀到自己可以收測試版更新', async () => {
    const f = setup();
    expect(await f.admin.getAccess()).toMatchObject({ previewUpdates: true, quiz: true });
  });
});
