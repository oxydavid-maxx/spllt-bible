import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { createDatabase } from '../../server/db';
import { letReadersIn } from '../../server/quiz';
import { createApiHandler } from '../../server/routes';
import type { FormFetch } from '../../server/quizForm';

// 答題、選填邀請碼、測試者名單 (光佑 2026-12-12). Google is never reached: the pages are the test form's own, saved.
const fixture = (name: string) => readFileSync(new URL(`../fixtures/quiz/${name}`, import.meta.url), 'utf8');
const FORM = 'https://docs.google.com/forms/d/e/FORM_ID_PLACEHOLDER/';
// A code that exists only in this test; the church's code lives in the private settings.
const TEST_CODE = 'test-only-code';
const databases: Array<{ close(): void }> = [];
afterEach(() => databases.splice(0).forEach((db) => db.close()));

// 2026-12-08 is a Tuesday in Taipei.
function setup(options: { inviteNeeded?: boolean; openTrial?: boolean; testers?: string[]; launched?: boolean; admins?: string[]; now?: string; scorePage?: string } = {}) {
  const db = createDatabase({ members: ['tester', 'other', 'admin'].map((id) => ({ id, displayName: `測試${id}`, groupId: 'g' })) });
  databases.push(db);
  const calls: Array<{ method: string; url: string; body?: string }> = [];
  const upstream = { failSend: false, failScore: false, rejectSend: false, formPage: null as string | null };
  const quizFetch: FormFetch = async (url, init) => {
    calls.push({ method: init?.method ?? 'GET', url, body: init?.body });
    if (url.includes('/formResponse') && upstream.failSend) throw new Error('offline');
    if (url.includes('/viewscore') && upstream.failScore) throw new Error('offline');
    // Google answers a refused send with the form again.
    if (url.includes('/formResponse') && upstream.rejectSend) return { ok: true, status: 200, url, text: async () => fixture('viewform.html'), headers: { get: () => null } };
    const html = url.includes('/viewform') ? upstream.formPage ?? fixture('viewform.html') : url.includes('/formResponse') ? fixture('response.html') : fixture(options.scorePage ?? 'viewscore-20.html');
    return { ok: true, status: 200, url, text: async () => html, headers: { get: () => null } };
  };
  let clock = new Date(options.now ?? '2026-12-08T02:00:00Z');
  const api = createApiHandler({ db, fixtureToken: 'fixture', adminMemberIds: options.admins ?? ['admin'], now: () => clock, quizFetch,
    quiz: { openTrial: options.openTrial, testerMemberIds: options.testers ?? ['tester', 'admin'], launched: options.launched ?? false, inviteCode: TEST_CODE, inviteNeeded: options.inviteNeeded ?? true } });
  const call = (memberId: string, method: string, url: string, body?: unknown) => api({ method, url, headers: { authorization: 'Bearer fixture', 'x-qingmu-member-id': memberId, 'x-qingmu-quiz-2027': '1', 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const access = async (memberId: string) => ((await call(memberId, 'GET', '/api/me/profile')).body as { access: { joinState: string; tabs: string[]; quiz: boolean; previewUpdates: boolean; tester: boolean } }).access;
  const setForm = (date = '2026-12-08') => call('admin', 'PUT', `/api/admin/quiz-forms/${date}`, { url: `${FORM}viewform?usp=sf_link` });
  const identity = (memberId: string) => call(memberId, 'PUT', '/api/me/quiz-identity', { name: '王小明', group: '應許' });
  // Question 4 wrong, as in the saved score page.
  const answers = { '1900622195': '高大輝煌', '788504642': '三萬六千人管理耶和華殿的事' };
  return { db, api, call, access, setForm, identity, answers, calls, upstream, at: (iso: string) => { clock = new Date(iso); } };
}

/** The saved form with its questions changed, as a teacher would in the form editor. */
function formPage(change: (items: any[]) => void): string {
  const html = fixture('viewform.html');
  const raw = html.match(/FB_PUBLIC_LOAD_DATA_ = ([\s\S]*?);\s*<\/script>/)![1];
  const data = JSON.parse(raw);
  change(data[1][1]);
  return html.replace(raw, () => JSON.stringify(data));
}

describe('測試者名單：新功能只對名單上的人打開', () => {
  it('試用不用登記：每個會友都有測試版開關，打開就是測試者；沒打開的跟以前一樣，2027 起不再有', async () => {
    const seen = async (f: ReturnType<typeof setup>) => ((await f.api({ method: 'GET', url: '/api/me/profile', headers: { authorization: 'Bearer fixture', 'x-qingmu-member-id': 'other' } })).body as { access: Record<string, unknown> }).access;
    const open = setup({ openTrial: true });
    expect(await seen(open)).toEqual({ joinState: 'legacy', tabs: ['announcements', 'reader', 'progress'], quiz: false, previewUpdates: true, tester: false });
    expect(await open.access('other')).toMatchObject({ quiz: true, tester: true });
    expect((await open.call('other', 'GET', '/api/quiz/link')).status).toBe(200);
    expect((await open.call('other', 'GET', '/api/points/people?scope=all')).status).toBe(403);
    expect(await setup().access('other')).toMatchObject({ quiz: false, tester: false, previewUpdates: false });
    const later = setup({ openTrial: true, now: '2027-01-02T02:00:00Z' });
    expect([await seen(later), await later.access('other')]).toEqual([expect.objectContaining({ previewUpdates: false }), expect.objectContaining({ tester: false })]);
  });
  it('測試者換回大家用的版本，看到的跟會友一樣，只多測試版開關；上線後還沒更新的 App 也維持三個分頁', async () => {
    const seen = async (f: ReturnType<typeof setup>, memberId: string) => ((await f.api({ method: 'GET', url: '/api/me/profile', headers: { authorization: 'Bearer fixture', 'x-qingmu-member-id': memberId } })).body as { access: Record<string, unknown> }).access;
    const member = { joinState: 'legacy', tabs: ['announcements', 'reader', 'progress'], quiz: false, tester: false };
    expect(await seen(setup(), 'tester')).toEqual({ ...member, previewUpdates: true });
    expect(await seen(setup(), 'other')).toEqual({ ...member, previewUpdates: false });
    expect(await seen(setup({ launched: true }), 'tester')).toEqual({ ...member, previewUpdates: true });
    expect(await setup({ launched: true }).access('other')).toMatchObject({ quiz: true });
  });

  it('非測試者拿不到新功能，維持三個分頁', async () => {
    const f = setup();
    expect(await f.access('other')).toEqual({ joinState: 'legacy', tabs: ['announcements', 'reader', 'progress'], quiz: false, previewUpdates: false, tester: false });
    expect((await f.call('other', 'GET', '/api/quiz/today')).status).toBe(404);
    expect((await f.call('other', 'GET', '/api/quiz/status')).status).toBe(404);
    expect((await f.call('other', 'GET', '/api/me/quiz-summary')).status).toBe(404);
    expect((await f.call('other', 'POST', '/api/quiz/2026-12-08/answers', { answers: f.answers })).status).toBe(404);
    expect((await f.call('other', 'POST', '/api/me/join/replay')).status).toBe(403);
    // Not even the new group number: 全教會 keeps counting readers for them.
    expect(((await f.call('other', 'GET', '/api/points/group?month=2026-12&congregation=main&metric=quiz')).body as { metric: string }).metric).toBe('reading');
  });

  it('測試者看到四個分頁和「先收到測試版更新」，但不是管理者', async () => {
    const f = setup();
    expect(await f.access('tester')).toEqual({ joinState: 'legacy', tabs: ['announcements', 'reader', 'quiz', 'progress'], quiz: true, previewUpdates: true, tester: true });
    const profile = (await f.call('tester', 'GET', '/api/me/profile')).body as { capabilities: { canViewAllScores: boolean } };
    expect(profile.capabilities.canViewAllScores).toBe(false);
    expect((await f.call('tester', 'GET', '/api/points/people?scope=all')).status).toBe(403);
    expect((await f.call('tester', 'GET', '/api/admin/documents')).status).toBe(403);
    expect((await f.call('tester', 'GET', '/api/admin/quiz-forms?from=2026-12-07&to=2026-12-12')).status).toBe(403);
  });

  it('管理者照舊看得到測試版更新開關；不在名單上就沒有答題', async () => {
    const f = setup({ testers: ['tester'] });
    expect(await f.access('admin')).toMatchObject({ quiz: false, previewUpdates: true, tester: false });
  });

  it('維護者上線後，舊帳號全部看得到答題', async () => {
    const f = setup({ testers: [], launched: true });
    expect(await f.access('other')).toMatchObject({ joinState: 'legacy', tabs: ['announcements', 'reader', 'quiz', 'progress'], quiz: true, tester: false });
  });
});

describe('新人開頭與選填邀請碼', () => {
  it('邀請碼先不用 (光佑 2026-12-25)：填名字和小組就看得到全部；以前沒填碼的人也一樣', async () => {
    const f = setup({ inviteNeeded: false });
    await f.call('tester', 'POST', '/api/me/join/replay');
    expect(await f.access('tester')).toMatchObject({ joinState: 'pending', tabs: ['reader'] });
    const joined = await f.call('tester', 'PUT', '/api/me/join', { name: '王小明', group: '應許', inviteCode: 'an old app sends anything' });
    expect((joined.body as { access: unknown }).access).toMatchObject({ joinState: 'invited', tabs: ['announcements', 'reader', 'quiz', 'progress'], quiz: true });
    f.db.db.prepare("UPDATE quiz_members SET join_state = 'reading' WHERE member_id = 'tester'").run();
    letReadersIn(f.db.db);
    expect(await f.access('tester')).toMatchObject({ joinState: 'invited', quiz: true });
  });

  it('沒邀請碼只回讀經；公告、答題、積分的資料都不給', async () => {
    const f = setup();
    await f.setForm();
    expect((await f.call('tester', 'POST', '/api/me/join/replay')).status).toBe(200);
    expect(await f.access('tester')).toMatchObject({ joinState: 'pending', tabs: ['reader'], quiz: false });
    const joined = await f.call('tester', 'PUT', '/api/me/join', { name: '王小明', group: '應許', inviteCode: '' });
    expect((joined.body as { access: unknown }).access).toMatchObject({ joinState: 'reading', tabs: ['reader'], quiz: false });
    for (const path of ['/api/quiz/today', '/api/quiz/status', '/api/bulletins', '/api/points/group', '/api/points/people?scope=friends', '/api/me/quiz-summary']) {
      const refused = await f.call('tester', 'GET', path);
      expect([path, refused.status, (refused.body as { error: { code: string } }).error.code]).toEqual([path, 403, 'INVITE_REQUIRED']);
    }
    // Reading itself is untouched.
    expect((await f.call('tester', 'GET', '/api/me/reading-days?from=2026-12-08&to=2026-12-08')).status).toBe(200);
    expect(((await f.call('tester', 'GET', '/api/me/profile')).body as { displayName: string }).displayName).toBe('王小明');
  });

  it('填對邀請碼，公告、答題、積分三個分頁出現', async () => {
    const f = setup();
    await f.call('tester', 'POST', '/api/me/join/replay');
    await f.call('tester', 'PUT', '/api/me/join', { name: '王小明', group: '應許' });
    const wrong = await f.call('tester', 'POST', '/api/me/invite', { inviteCode: 'not-the-code' });
    expect([wrong.status, (wrong.body as { error: { code: string } }).error.code]).toEqual([403, 'INVITE_CODE_WRONG']);
    expect(await f.access('tester')).toMatchObject({ joinState: 'reading', tabs: ['reader'] });
    const right = await f.call('tester', 'POST', '/api/me/invite', { inviteCode: ` ${TEST_CODE} ` });
    expect((right.body as { access: unknown }).access).toMatchObject({ joinState: 'invited', tabs: ['announcements', 'reader', 'quiz', 'progress'], quiz: true });
  });

  it('加入時就填對邀請碼，直接看到全部；填錯什麼都不存', async () => {
    const f = setup();
    await f.call('tester', 'POST', '/api/me/join/replay');
    const wrong = await f.call('tester', 'PUT', '/api/me/join', { name: '王小明', group: '應許', inviteCode: 'nope' });
    expect(wrong.status).toBe(403);
    expect(await f.access('tester')).toMatchObject({ joinState: 'pending' });
    const right = await f.call('tester', 'PUT', '/api/me/join', { name: '王小明', group: '尚未加入小組', inviteCode: TEST_CODE });
    expect((right.body as { access: unknown }).access).toMatchObject({ joinState: 'invited', quiz: true });
    expect((await f.call('tester', 'PUT', '/api/me/join', { name: '王小明', group: '應許' })).status).toBe(409);
  });

  it('名字和小組要填；小組只能是表單那一份', async () => {
    const f = setup();
    await f.call('tester', 'POST', '/api/me/join/replay');
    for (const body of [{ name: '', group: '應許' }, { name: '王小明', group: '不存在的小組' }, { name: '王小明' }]) {
      expect((await f.call('tester', 'PUT', '/api/me/join', body)).status).toBe(400);
    }
  });

  it('邀請碼猜太多次要等一下', async () => {
    const f = setup();
    await f.call('tester', 'POST', '/api/me/join/replay');
    await f.call('tester', 'PUT', '/api/me/join', { name: '王小明', group: '應許' });
    for (let attempt = 0; attempt < 8; attempt++) expect((await f.call('tester', 'POST', '/api/me/invite', { inviteCode: `guess-${attempt}` })).status).toBe(403);
    expect((await f.call('tester', 'POST', '/api/me/invite', { inviteCode: TEST_CODE })).status).toBe(429);
    f.at('2026-12-08T02:11:00Z');
    expect((await f.call('tester', 'POST', '/api/me/invite', { inviteCode: TEST_CODE })).status).toBe(200);
  });

  it('沒設定邀請碼的後端，什麼碼都不對', async () => {
    const db = createDatabase({ members: [{ id: 'tester', displayName: '測試', groupId: 'g' }] });
    databases.push(db);
    const api = createApiHandler({ db, fixtureToken: 'fixture', quiz: { testerMemberIds: ['tester'], launched: false, inviteCode: '', inviteNeeded: true } });
    const call = (method: string, url: string, body?: unknown) => api({ method, url, headers: { authorization: 'Bearer fixture', 'x-qingmu-member-id': 'tester' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    await call('POST', '/api/me/join/replay');
    await call('PUT', '/api/me/join', { name: '王小明', group: '應許' });
    expect((await call('POST', '/api/me/invite', { inviteCode: '' })).status).toBe(403);
    expect((await call('POST', '/api/me/invite', { inviteCode: ' ' })).status).toBe(403);
  });

  it('上線後新登入的人從加入頁開始；舊帳號不用', async () => {
    const db = createDatabase({ members: [{ id: 'old', displayName: '舊', groupId: 'g' }] });
    databases.push(db);
    const api = createApiHandler({ db, sessionSecret: 'secret', autoProvisionGoogleMembers: true, quiz: { testerMemberIds: [], launched: true, inviteCode: TEST_CODE, inviteNeeded: true },
      productionGoogleAuth: { verify: async () => ({ provider: 'google' as const, subject: 'new-subject', displayName: '新人' }), resolveMember: async () => null } });
    const session = await api({ method: 'POST', url: '/api/session/google', headers: { authorization: 'Bearer id-token', 'x-qingmu-join-screen': '1' }, body: JSON.stringify({ session_type: 'device' }) });
    const { sessionToken, memberId } = session.body as { sessionToken: string; memberId: string };
    const profile = await api({ method: 'GET', url: '/api/me/profile', headers: { authorization: `Bearer ${sessionToken}` } });
    expect((profile.body as { access: unknown }).access).toMatchObject({ joinState: 'pending', tabs: ['reader'], quiz: false });
    expect(db.db.prepare('SELECT join_state FROM quiz_members WHERE member_id = ?').get(memberId)).toEqual({ join_state: 'pending' });
    expect(db.db.prepare("SELECT COUNT(*) AS rows FROM quiz_members WHERE member_id = 'old'").get()).toEqual({ rows: 0 });
  });

  it('上線後用舊版 App 第一次登入的人：舊版沒有加入頁，維持三個分頁，公告和積分照常給', async () => {
    const db = createDatabase({ members: [] });
    databases.push(db);
    const api = createApiHandler({ db, sessionSecret: 'secret', autoProvisionGoogleMembers: true, quiz: { testerMemberIds: [], launched: true, inviteCode: TEST_CODE, inviteNeeded: true },
      productionGoogleAuth: { verify: async () => ({ provider: 'google' as const, subject: 'new-subject', displayName: '新人' }), resolveMember: async () => null } });
    // An app from before this feature signs in without the header.
    const session = await api({ method: 'POST', url: '/api/session/google', headers: { authorization: 'Bearer id-token' }, body: JSON.stringify({ session_type: 'device' }) });
    const headers = { authorization: `Bearer ${(session.body as { sessionToken: string }).sessionToken}` };
    const profile = await api({ method: 'GET', url: '/api/me/profile', headers });
    expect((profile.body as { access: { joinState: string; tabs: string[] } }).access).toMatchObject({ joinState: 'legacy', tabs: ['announcements', 'reader', 'progress'] });
    expect((await api({ method: 'GET', url: '/api/points/group?month=2026-12', headers })).status).not.toBe(403);
    expect(db.db.prepare('SELECT COUNT(*) AS rows FROM quiz_members').get()).toEqual({ rows: 0 });
  });

  it('還沒上線時，新登入的人維持現狀', async () => {
    const db = createDatabase({ members: [] });
    databases.push(db);
    const api = createApiHandler({ db, sessionSecret: 'secret', autoProvisionGoogleMembers: true, quiz: { testerMemberIds: [], launched: false, inviteCode: TEST_CODE },
      productionGoogleAuth: { verify: async () => ({ provider: 'google' as const, subject: 'new-subject', displayName: '新人' }), resolveMember: async () => null } });
    const session = await api({ method: 'POST', url: '/api/session/google', headers: { authorization: 'Bearer id-token' }, body: JSON.stringify({ session_type: 'device' }) });
    const profile = await api({ method: 'GET', url: '/api/me/profile', headers: { authorization: `Bearer ${(session.body as { sessionToken: string }).sessionToken}` } });
    expect((profile.body as { access: unknown }).access).toMatchObject({ joinState: 'legacy', tabs: ['announcements', 'reader', 'progress'], quiz: false });
    expect(db.db.prepare('SELECT COUNT(*) AS rows FROM quiz_members').get()).toEqual({ rows: 0 });
  });
});

describe('每天的表單網址', () => {
  it('管理者貼上網址，後端馬上讀題；清單不含週日', async () => {
    // The administrator is not a tester here: a tester's list has the Sundays too (週日試答, quizV2.test.ts).
    const f = setup({ testers: [], launched: true });
    const saved = await f.setForm();
    expect(saved.body).toMatchObject({ day: { date: '2026-12-08', url: `${FORM}viewform`, title: '歷代志上22-24 ；提摩太後書3', questionCount: 10, groupMismatches: [] } });
    const listed = (await f.call('admin', 'GET', '/api/admin/quiz-forms?from=2026-12-06&to=2026-12-13')).body as { days: Array<{ date: string; url: string | null }> };
    expect(listed.days.map((day) => day.date)).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12']);
    expect(listed.days.filter((day) => day.url).map((day) => day.date)).toEqual(['2026-12-08']);
  });

  it('不是 Google 表單的網址、週日，都不收 (測試者的週日試答另見 quizV2.test.ts)', async () => {
    // Launched, and the administrator is not a tester: Sunday is a day without questions for them too.
    const f = setup({ testers: [], launched: true });
    const bad = await f.call('admin', 'PUT', '/api/admin/quiz-forms/2026-12-08', { url: 'https://example.com/form' });
    expect([bad.status, (bad.body as { error: { code: string } }).error.code]).toEqual([400, 'QUIZ_URL_INVALID']);
    const sunday = await f.call('admin', 'PUT', '/api/admin/quiz-forms/2026-12-13', { url: `${FORM}viewform` });
    expect([sunday.status, (sunday.body as { error: { code: string } }).error.code]).toEqual([400, 'QUIZ_NO_SUNDAY']);
    expect(f.calls.some((call) => call.url.includes('example.com'))).toBe(false);
  });

  it('可以拿掉貼錯的那一天', async () => {
    const f = setup();
    await f.setForm();
    expect((await f.call('admin', 'DELETE', '/api/admin/quiz-forms/2026-12-08')).body).toEqual({ removed: true });
    expect(((await f.call('tester', 'GET', '/api/quiz/today')).body as { state: string }).state).toBe('none');
  });
});

describe('答題', () => {
  it('一頁列出當天所有題目，帶著名字和小組', async () => {
    const f = setup();
    await f.setForm();
    await f.identity('tester');
    const day = (await f.call('tester', 'GET', '/api/quiz/today')).body as { state: string; scope: string; questions: Array<{ id: string; options: string[] }>; identity: unknown; groupOptions: string[] };
    expect(day.state).toBe('open');
    expect(day.scope).toBe('歷代志上22-24 ；提摩太後書3');
    expect(day.questions).toHaveLength(10);
    expect(day.identity).toEqual({ name: '王小明', group: '應許' });
    expect(day.groupOptions).toContain('尚未加入小組');
    expect((await f.call('tester', 'GET', '/api/quiz/status')).body).toEqual({ date: '2026-12-08', waiting: true });
  });

  it('送出：POST 到表單、讀回 18/20 和答錯題的正確答案', async () => {
    const f = setup();
    await f.setForm();
    await f.identity('tester');
    const sent = await f.call('tester', 'POST', '/api/quiz/2026-12-08/answers', { answers: f.answers });
    expect(sent.status).toBe(200);
    const day = sent.body as { state: string; result: { score: number; maxScore: number; scorePending: boolean; questionCount: number; wrong: Array<{ title: string; options: string[]; chosen: string; correct: string }> } };
    expect(day.state).toBe('done');
    expect(day.result).toMatchObject({ score: 18, maxScore: 20, scorePending: false, questionCount: 10 });
    expect(day.result.wrong).toEqual([{ title: '4. 在聖殿的分工分組時，大衛安排', options: ['三萬六千人管理耶和華殿的事', '六千人作官長和士師', '六千人作守門的', '六千人用樂器頌讚耶和華'], chosen: '三萬六千人管理耶和華殿的事', correct: '六千人作官長和士師' }]);
    const post = f.calls.find((call) => call.method === 'POST')!;
    expect(post.url.startsWith(`${FORM}formResponse`)).toBe(true);
    const fields = new URLSearchParams(post.body);
    expect([fields.get('entry.369205000'), fields.get('entry.1183236411'), fields.get('entry.788504642')]).toEqual(['王小明', '應許', '三萬六千人管理耶和華殿的事']);
    expect((await f.call('tester', 'GET', '/api/quiz/status')).body).toEqual({ date: '2026-12-08', waiting: false });
  });

  it('滿分 10 分的表單就顯示 10 分', async () => {
    const f = setup({ scorePage: 'viewscore-10.html' });
    await f.setForm();
    await f.identity('tester');
    const day = (await f.call('tester', 'POST', '/api/quiz/2026-12-08/answers', { answers: f.answers })).body as { result: unknown };
    expect(day.result).toMatchObject({ score: 9, maxScore: 10 });
  });

  it('同一天再送一次不會送第二份到表單', async () => {
    const f = setup();
    await f.setForm();
    await f.identity('tester');
    await f.call('tester', 'POST', '/api/quiz/2026-12-08/answers', { answers: f.answers });
    const again = await f.call('tester', 'POST', '/api/quiz/2026-12-08/answers', { answers: f.answers });
    expect((again.body as { result: { score: number } }).result.score).toBe(18);
    expect(f.calls.filter((call) => call.method === 'POST')).toHaveLength(1);
  });

  it('表單送不出去：回報失敗、可以重送，什麼都沒記', async () => {
    const f = setup();
    await f.setForm();
    await f.identity('tester');
    f.upstream.rejectSend = true;
    const failed = await f.call('tester', 'POST', '/api/quiz/2026-12-08/answers', { answers: f.answers });
    expect([failed.status, failed.body]).toEqual([502, { error: { code: 'QUIZ_SUBMIT_FAILED', retryable: true } }]);
    expect((await f.call('tester', 'GET', '/api/quiz/today')).body).toMatchObject({ state: 'open', sendUncertain: false });
    f.upstream.rejectSend = false;
    const retried = await f.call('tester', 'POST', '/api/quiz/2026-12-08/answers', { answers: f.answers });
    expect((retried.body as { result: { score: number } }).result.score).toBe(18);
  });

  it('送出後沒等到表單的回應：不確定有沒有收到，不會自己再送；本人說要才再送一次', async () => {
    const f = setup();
    await f.setForm();
    await f.identity('tester');
    f.upstream.failSend = true; // the connection dropped after the answers left
    const lost = await f.call('tester', 'POST', '/api/quiz/2026-12-08/answers', { answers: f.answers });
    expect([lost.status, lost.body]).toEqual([409, { error: { code: 'QUIZ_SUBMIT_UNCERTAIN', retryable: false } }]);
    f.upstream.failSend = false;
    expect((await f.call('tester', 'GET', '/api/quiz/today')).body).toMatchObject({ state: 'open', sendUncertain: true });
    // 重送 without saying so sends nothing.
    const again = await f.call('tester', 'POST', '/api/quiz/2026-12-08/answers', { answers: f.answers });
    expect((again.body as { error: { code: string } }).error.code).toBe('QUIZ_SUBMIT_UNCERTAIN');
    expect(f.calls.filter((call) => call.method === 'POST')).toHaveLength(1);
    expect((await f.call('tester', 'GET', '/api/quiz/status')).body).toEqual({ date: '2026-12-08', waiting: true });
    const resent = await f.call('tester', 'POST', '/api/quiz/2026-12-08/answers', { answers: f.answers, resend: true });
    expect(resent.body).toMatchObject({ state: 'done', result: { score: 18 } });
    expect(f.calls.filter((call) => call.method === 'POST')).toHaveLength(2);
    expect(f.db.db.prepare('SELECT COUNT(*) AS rows FROM quiz_send_attempts').get()).toEqual({ rows: 0 });
  });

  it('表單把題目設成必答：缺必答題先擋下來、說是哪幾題，不送到表單', async () => {
    const f = setup();
    f.upstream.formPage = formPage((items) => { items[2][4][0][2] = 1; items[3][4][0][2] = 1; });
    await f.setForm();
    await f.identity('tester');
    const day = (await f.call('tester', 'GET', '/api/quiz/today')).body as { questions: Array<{ required: boolean }> };
    expect(day.questions.map((question) => question.required)).toEqual([true, true, false, false, false, false, false, false, false, false]);
    const blocked = await f.call('tester', 'POST', '/api/quiz/2026-12-08/answers', { answers: { '788504642': '三萬六千人管理耶和華殿的事' } });
    expect([blocked.status, blocked.body]).toEqual([400, { error: { code: 'QUIZ_REQUIRED_MISSING', retryable: false, missing: [1, 2] } }]);
    expect(f.calls.filter((call) => call.method === 'POST')).toHaveLength(0);
  });

  it('老師在表單加了新小組：選得到、存得起來、送得出去', async () => {
    const f = setup();
    f.upstream.formPage = formPage((items) => { items[1][4][0][1].push(['新小組', null, null, null, 0]); });
    await f.setForm();
    expect(((await f.call('tester', 'GET', '/api/quiz/today')).body as { groupOptions: string[] }).groupOptions).toContain('新小組');
    expect((await f.call('tester', 'PUT', '/api/me/quiz-identity', { name: '王小明', group: '新小組' })).status).toBe(200);
    expect((await f.call('tester', 'PUT', '/api/me/quiz-identity', { name: '王小明', group: '沒這一組' })).status).toBe(400);
    const sent = await f.call('tester', 'POST', '/api/quiz/2026-12-08/answers', { answers: f.answers });
    expect(sent.status).toBe(200);
    expect(new URLSearchParams(f.calls.find((call) => call.method === 'POST')!.body).get('entry.1183236411')).toBe('新小組');
  });

  it('存好的小組不在今天表單的名單裡 (老師改了名字)：答題頁請他重選，不是一直重送', async () => {
    const f = setup();
    await f.identity('tester'); // 應許, saved before today's form was known
    f.upstream.formPage = formPage((items) => { items[1][4][0][1] = items[1][4][0][1].filter((option: string[]) => option[0] !== '應許'); });
    await f.setForm();
    const day = (await f.call('tester', 'GET', '/api/quiz/today')).body as { identity: unknown; groupOptions: string[] };
    expect(day.identity).toEqual({ name: '王小明', group: null });
    expect(day.groupOptions).not.toContain('應許');
    const sent = await f.call('tester', 'POST', '/api/quiz/2026-12-08/answers', { answers: f.answers });
    expect((sent.body as { error: { code: string } }).error.code).toBe('QUIZ_GROUP_STALE');
  });

  it('當天沒讀到的分數，之後打開答題頁或積分頁會補讀回來', async () => {
    const f = setup();
    await f.setForm();
    await f.identity('tester');
    f.upstream.failScore = true;
    await f.call('tester', 'POST', '/api/quiz/2026-12-08/answers', { answers: f.answers });
    expect((await f.call('tester', 'GET', '/api/me/quiz-summary?month=2026-12')).body).toMatchObject({ quizPoints: 0, quizDays: 1 });
    f.upstream.failScore = false;
    f.at('2026-12-09T02:00:00Z'); // the next day: yesterday's questions can no longer be sent
    expect((await f.call('tester', 'GET', '/api/me/quiz-summary?month=2026-12')).body).toMatchObject({ quizPoints: 18, quizDays: 1 });
    expect(f.calls.filter((call) => call.method === 'POST')).toHaveLength(1);
  });

  it('同一天回到答題頁，沒讀到的分數也補讀', async () => {
    const f = setup();
    await f.setForm();
    await f.identity('tester');
    f.upstream.failScore = true;
    await f.call('tester', 'POST', '/api/quiz/2026-12-08/answers', { answers: f.answers });
    f.upstream.failScore = false;
    f.at('2026-12-08T02:05:00Z');
    expect((await f.call('tester', 'GET', '/api/quiz/today')).body).toMatchObject({ state: 'done', result: { score: 18, maxScore: 20, scorePending: false } });
  });

  it('表單收下了但分數讀不到：說分數還沒讀到，重試只讀分數，不重送', async () => {
    const f = setup();
    await f.setForm();
    await f.identity('tester');
    f.upstream.failScore = true;
    const sent = await f.call('tester', 'POST', '/api/quiz/2026-12-08/answers', { answers: f.answers });
    expect((sent.body as { state: string; result: unknown }).result).toMatchObject({ score: null, scorePending: true });
    f.upstream.failScore = false;
    const retried = await f.call('tester', 'POST', '/api/quiz/2026-12-08/answers', { answers: f.answers });
    expect((retried.body as { result: unknown }).result).toMatchObject({ score: 18, maxScore: 20, scorePending: false });
    expect(f.calls.filter((call) => call.method === 'POST')).toHaveLength(1);
  });

  it('還沒選小組不能送；不是選項的答案不收', async () => {
    const f = setup();
    await f.setForm();
    const noGroup = await f.call('tester', 'POST', '/api/quiz/2026-12-08/answers', { answers: f.answers });
    expect([noGroup.status, (noGroup.body as { error: { code: string } }).error.code]).toEqual([409, 'QUIZ_GROUP_REQUIRED']);
    await f.identity('tester');
    const invalid = await f.call('tester', 'POST', '/api/quiz/2026-12-08/answers', { answers: { '1900622195': '不在選項裡' } });
    expect(invalid.status).toBe(400);
    expect((await f.call('tester', 'POST', '/api/quiz/2026-12-08/answers', { answers: {} })).status).toBe(400);
    expect((await f.call('tester', 'POST', '/api/quiz/2026-12-07/answers', { answers: f.answers })).status).toBe(409);
    expect(f.calls.filter((call) => call.method === 'POST')).toHaveLength(0);
  });

  it('還沒貼表單的日子說還沒有題目；週日休息並回這週答了幾天、幾分', async () => {
    const f = setup();
    expect(((await f.call('tester', 'GET', '/api/quiz/today')).body as { state: string }).state).toBe('none');
    await f.setForm();
    await f.setForm('2026-12-09');
    await f.identity('tester');
    await f.call('tester', 'POST', '/api/quiz/2026-12-08/answers', { answers: f.answers });
    f.at('2026-12-13T02:00:00Z'); // Sunday
    const sunday = (await f.call('tester', 'GET', '/api/quiz/today')).body as { state: string; week: { answeredDays: number; formDays: number; score: number; days: Array<{ date: string; answered: boolean; score: number | null }> } };
    expect(sunday.state).toBe('rest');
    expect(sunday.week).toMatchObject({ answeredDays: 1, formDays: 2, score: 18 });
    expect(sunday.week.days.map((day) => day.date)).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12']);
    expect((await f.call('tester', 'GET', '/api/quiz/status')).body).toEqual({ date: '2026-12-13', waiting: false });
  });
});

describe('分數：讀經和答題分開', () => {
  it('讀經照舊一天 1 分，答題積分是表單的分數，兩個數字不加總', async () => {
    const f = setup();
    await f.setForm();
    await f.identity('tester');
    const before = (await f.call('tester', 'GET', '/api/points/profiles/tester?scope=me')).body as { earnedTotal: number };
    await f.call('tester', 'POST', '/api/quiz/2026-12-08/answers', { answers: f.answers });
    const afterQuiz = (await f.call('tester', 'GET', '/api/points/profiles/tester?scope=me')).body as { earnedTotal: number };
    // Answering adds nothing to 讀經積分.
    expect(afterQuiz.earnedTotal).toBe(before.earnedTotal);
    expect((await f.call('tester', 'GET', '/api/me/quiz-summary?month=2026-12')).body).toEqual({ month: '2026-12', readingPoints: 0, quizPoints: 18, quizDays: 1, formDays: 1 });
    const read = await f.call('tester', 'PUT', '/api/me/completions/church-2026-09/2026-12-08', { operation_id: 'op-read-1', status: 'COMPLETED', expected_revision: 0 });
    expect(read.status).toBe(200);
    // Reading adds its one point and nothing to 答題積分.
    expect((await f.call('tester', 'GET', '/api/me/quiz-summary?month=2026-12')).body).toEqual({ month: '2026-12', readingPoints: 1, quizPoints: 18, quizDays: 1, formDays: 1 });
    const afterReading = (await f.call('tester', 'GET', '/api/points/profiles/tester?scope=me')).body as { earnedTotal: number };
    expect(afterReading.earnedTotal).toBe(before.earnedTotal + 1);
  });
});

describe('全教會一起答題', () => {
  it('每一格是那天答題的人數；沒邀請碼的人不算', async () => {
    const f = setup({ testers: ['tester', 'other', 'admin'] });
    await f.setForm();
    for (const member of ['tester', 'other', 'admin']) {
      await f.identity(member);
      await f.call(member, 'POST', '/api/quiz/2026-12-08/answers', { answers: f.answers });
    }
    const group = async () => (await f.call('tester', 'GET', '/api/points/group?month=2026-12&congregation=main&metric=quiz')).body as { metric: string; todayReaders: number | null; days: Array<{ date: string; readers: number | null }> };
    expect(await group()).toMatchObject({ metric: 'quiz', todayReaders: 3 });
    expect((await group()).days.find((day) => day.date === '2026-12-08')).toEqual({ date: '2026-12-08', readers: 3 });
    // 'other' turns out to be reading without a code: no longer in the number.
    f.db.db.prepare("UPDATE quiz_members SET join_state = 'reading' WHERE member_id = 'other'").run();
    expect(await group()).toMatchObject({ metric: 'quiz', todayReaders: 2 });
    // 光佑 2026-12-13「積分頁沒有變成答題的分數」: 青年 counts answerers too, only its own side's.
    const youth = async () => (await f.call('tester', 'GET', '/api/points/group?month=2026-12&congregation=youth&metric=quiz')).body as { metric: string; todayReaders: number | null };
    expect(await youth()).toMatchObject({ metric: 'quiz', todayReaders: 2 });
    f.db.db.prepare("INSERT INTO member_affiliations (member_id, congregation, chosen_at) VALUES ('admin', 'main', '2026-12-08T00:00:00Z') ON CONFLICT(member_id) DO UPDATE SET congregation = 'main'").run();
    expect(await youth()).toMatchObject({ metric: 'quiz', todayReaders: null });
    // An app that does not ask for the new number keeps counting readers.
    expect(((await f.call('tester', 'GET', '/api/points/group?month=2026-12&congregation=main')).body as { metric: string }).metric).toBe('reading');
  });
});

describe('刪除帳號', () => {
  it('答題紀錄、名字和小組一起刪掉', async () => {
    const f = setup();
    await f.setForm();
    await f.identity('tester');
    await f.call('tester', 'POST', '/api/quiz/2026-12-08/answers', { answers: f.answers });
    expect((await f.call('tester', 'DELETE', '/api/me', { confirmed: true })).status).toBe(200);
    expect(f.db.db.prepare("SELECT (SELECT COUNT(*) FROM quiz_submissions WHERE member_id = 'tester') AS answers, (SELECT COUNT(*) FROM quiz_members WHERE member_id = 'tester') AS members").get()).toEqual({ answers: 0, members: 0 });
  });

  it('送到一半的紀錄也一起刪掉', async () => {
    const f = setup();
    await f.setForm();
    await f.identity('other');
    f.upstream.failSend = true;
    // `other` is not a tester; a tester's unfinished send is what is deleted here.
    await f.identity('tester');
    await f.call('tester', 'POST', '/api/quiz/2026-12-08/answers', { answers: f.answers });
    expect(f.db.db.prepare("SELECT COUNT(*) AS rows FROM quiz_send_attempts WHERE member_id = 'tester'").get()).toEqual({ rows: 1 });
    expect((await f.call('tester', 'DELETE', '/api/me', { confirmed: true })).status).toBe(200);
    expect(f.db.db.prepare("SELECT COUNT(*) AS rows FROM quiz_send_attempts WHERE member_id = 'tester'").get()).toEqual({ rows: 0 });
  });
});

describe('假資料後端的答題 (模擬器流程用)', () => {
  it('開關把假資料成員放進測試者名單、給今天一份存好的表單；週日也有題目；關掉就回到現狀', async () => {
    const { FIXTURE_QUIZ_FORM_URL, fixtureQuizPages } = await import('../../server/fixtureQuiz');
    const db = createDatabase({ members: [{ id: 'fixture:self', displayName: '測試成員甲', groupId: 'G01' }] });
    databases.push(db);
    // 2026-12-13 is a Sunday.
    const api = createApiHandler({ db, fixtureToken: 'fixture', fixtureDefaultMemberId: 'fixture:self', now: () => new Date('2026-12-13T02:00:00Z'),
      quiz: { testerMemberIds: [], launched: false, inviteCode: TEST_CODE, sundayRest: false }, quizFetch: fixtureQuizPages(), fixtureQuiz: { memberId: 'fixture:self', formUrl: FIXTURE_QUIZ_FORM_URL } });
    const call = (method: string, url: string, body?: unknown) => api({ method, url, headers: { authorization: 'Bearer fixture' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    expect((await call('GET', '/api/quiz/today')).status).toBe(404);
    expect((await call('POST', '/api/fixture/quiz', { tester: true })).body).toEqual({ tester: true });
    await call('PUT', '/api/me/quiz-identity', { name: '測試成員甲', group: '應許' });
    expect(((await call('GET', '/api/quiz/today')).body as { state: string; questions: unknown[] })).toMatchObject({ state: 'open', date: '2026-12-13' });
    const sent = (await call('POST', '/api/quiz/2026-12-13/answers', { answers: { '788504642': '三萬六千人管理耶和華殿的事' } })).body as { result: unknown };
    expect(sent.result).toMatchObject({ score: 18, maxScore: 20 });
    expect((await call('POST', '/api/fixture/quiz', { tester: false })).body).toEqual({ tester: false });
    expect((await call('GET', '/api/quiz/today')).status).toBe(404);
  });

  it('一般的後端沒有這個開關', async () => {
    const f = setup();
    expect((await f.call('tester', 'POST', '/api/fixture/quiz', { tester: true })).status).toBe(404);
  });
});
