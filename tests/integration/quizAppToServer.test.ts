import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/services/clientInfo', () => ({ withClientHeaders: (fetchImpl: typeof fetch) => fetchImpl }));

import { createDatabase } from '../../server/db';
import { createApiHandler } from '../../server/routes';
import { FIXTURE_QUIZ_FORM_URL, fixtureQuizPages } from '../../server/fixtureQuiz';
import { createQuizClient, QuizApiError } from '../../src/services/quizClient';
import { readingOnly } from '../../src/domain/quiz';

// The app's own client against the real request handler: what the 答題 tab, the 加入 screen and the 積分 card send,
// and what they read back. Google is the saved pages (server/fixtureQuiz.ts).
const databases: Array<{ close(): void }> = [];
afterEach(() => databases.splice(0).forEach((db) => db.close()));

function setup() {
  const db = createDatabase({ members: ['tester', 'admin', 'other'].map((id) => ({ id, displayName: `測試${id}`, groupId: 'g' })) });
  databases.push(db);
  const api = createApiHandler({ db, fixtureToken: 'fixture', adminMemberIds: ['admin'], now: () => new Date('2026-12-08T02:00:00Z'), quizFetch: fixtureQuizPages(),
    quiz: { testerMemberIds: ['tester', 'admin'], launched: false, inviteCode: 'test-only-code' } });
  const clientFor = (memberId: string) => createQuizClient({
    baseUrl: 'https://backend.test', token: 'fixture', memberId,
    fetchImpl: (async (input: RequestInfo | URL, init?: RequestInit) => {
      const reply = await api({ method: init?.method ?? 'GET', url: String(input).replace('https://backend.test', ''), headers: { ...(init?.headers as Record<string, string>), 'x-qingmu-member-id': memberId }, body: typeof init?.body === 'string' ? init.body : undefined });
      return new Response(JSON.stringify(reply.body), { status: reply.status });
    }) as typeof fetch,
  });
  return { tester: clientFor('tester'), admin: clientFor('admin'), other: clientFor('other') };
}

describe('App → 後端 → 表單', () => {
  it('管理者貼網址，測試者答題、送出、讀回分數；小組只存小組、名字不變', async () => {
    const f = setup();
    await f.admin.setForm('2026-12-08', FIXTURE_QUIZ_FORM_URL);
    expect((await f.admin.listForms('2026-12-07', '2026-12-12')).find((day) => day.date === '2026-12-08')).toMatchObject({ questionCount: 10 });
    expect(await f.tester.isWaiting()).toBe(true);
    expect((await f.tester.saveGroup('應許')).identity.group).toBe('應許');
    const open = await f.tester.getToday();
    expect(open.state).toBe('open');
    // 我的帳戶 saves the group alone: the name on the form is the account's own.
    expect(open.identity).toEqual({ name: '測試tester', group: '應許' });
    const done = await f.tester.submit(open.date, { [open.questions[3].id]: open.questions[3].options[0] });
    expect(done.state).toBe('done');
    expect(done.result).toMatchObject({ score: 18, maxScore: 20, questionCount: 10 });
    expect(done.result!.wrong[0]).toMatchObject({ chosen: '三萬六千人管理耶和華殿的事', correct: '六千人作官長和士師' });
    expect(await f.tester.isWaiting()).toBe(false);
    expect(await f.tester.getIdentity()).toMatchObject({ identity: { name: '測試tester', group: '應許' }, stale: false });
  });

  it('加入畫面的小組和我的帳戶同一份 (光佑 2026-12-13)；舊後端沒有這條路，App 用內建名單', async () => {
    const f = setup();
    await f.admin.setForm('2026-12-08', FIXTURE_QUIZ_FORM_URL);
    await f.tester.replayJoin();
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
    await expect(f.other.getToday()).rejects.toBeInstanceOf(QuizApiError);
  });

  it('新人開頭：沒填邀請碼只有讀經，填對之後三個分頁出現', async () => {
    const f = setup();
    expect((await f.tester.replayJoin()).joinState).toBe('pending');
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
