import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDatabase } from '../../server/db';
import { createApiHandler } from '../../server/routes';
import { ensureQuizSchema, groupAnswering, notSunday, publicCount, quizScoreHistory } from '../../server/quiz';
import type { FormFetch } from '../../server/quizForm';

// 答題 v2 (光佑 2026-12-13): 我的小組在帳戶改、積分卡加答題、一起答題只寫人數、測試者週日試答。Google is never reached.
const fixture = (name: string) => readFileSync(new URL(`../fixtures/quiz/${name}`, import.meta.url), 'utf8');
const FORM = 'https://docs.google.com/forms/d/e/FORM_ID_PLACEHOLDER/';
const databases: Array<{ close(): void }> = [];
afterEach(() => databases.splice(0).forEach((db) => db.close()));

const MEMBERS = ['tester', 'other', 'admin', ...Array.from({ length: 12 }, (_, index) => `m${index + 1}`)];

/** The saved form with its items changed, as a teacher would in the form editor. */
function formPage(change: (items: any[]) => void): string {
  const html = fixture('viewform.html');
  const raw = html.match(/FB_PUBLIC_LOAD_DATA_ = ([\s\S]*?);\s*<\/script>/)![1];
  const data = JSON.parse(raw);
  change(data[1][1]);
  return html.replace(raw, () => JSON.stringify(data));
}
const renameGroup = (from: string, to: string) => formPage((items) => { items[1][4][0][1] = items[1][4][0][1].map((option: string[]) => option[0] === from ? [to, ...option.slice(1)] : option); });

// 2026-12-08 is a Tuesday in Taipei; 2026-12-13 a Sunday.
function setup(options: { testers?: string[]; now?: string } = {}) {
  const db = createDatabase({ members: MEMBERS.map((id) => ({ id, displayName: `測試${id}`, groupId: 'g' })) });
  databases.push(db);
  const upstream = { formPage: null as string | null };
  const sentBodies: string[] = [];
  const quizFetch: FormFetch = async (url, init) => {
    if (url.includes('/formResponse')) sentBodies.push(init?.body ?? '');
    const html = url.includes('/viewform') ? upstream.formPage ?? fixture('viewform.html') : url.includes('/formResponse') ? fixture('response.html') : fixture('viewscore-20.html');
    return { ok: true, status: 200, url, text: async () => html, headers: { get: () => null } };
  };
  let clock = new Date(options.now ?? '2026-12-08T02:00:00Z');
  const api = createApiHandler({ db, fixtureToken: 'fixture', adminMemberIds: ['admin'], now: () => clock, quizFetch,
    quiz: { testerMemberIds: options.testers ?? MEMBERS, launched: false } });
  const call = (memberId: string, method: string, url: string, body?: unknown) => api({ method, url, headers: { authorization: 'Bearer fixture', 'x-qingmu-member-id': memberId, 'x-qingmu-quiz-2027': '1', 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const at = (iso: string) => { clock = new Date(iso); };
  const today = () => new Date(clock.getTime() + 8 * 3_600_000).toISOString().slice(0, 10);
  const setForm = (date = today()) => call('admin', 'PUT', `/api/admin/quiz-forms/${date}`, { url: `${FORM}viewform` });
  const choose = (memberId: string, group: string) => call(memberId, 'PUT', '/api/me/quiz-identity', { group });
  const answers = { '1900622195': '高大輝煌', '788504642': '三萬六千人管理耶和華殿的事' };
  const answer = (memberId: string) => call(memberId, 'POST', `/api/quiz/${today()}/answers`, { answers });
  type Group = { scope: string; groupName?: string; metric: string; todayReaders: number | null; yesterdayReaders: number | null; monthReads: number; prizes: unknown[]; days: Array<{ date: string; readers: number | null }> };
  const group = async (memberId: string, query: string) => { const reply = await call(memberId, 'GET', `/api/points/group?metric=quiz&${query}`); return { status: reply.status, body: reply.body as Group & { error?: { code: string } } }; };
  return { db, call, at, setForm, choose, answer, answers, group, upstream, sentBodies };
}

describe('我的小組：只在我的帳戶改', () => {
  it('帳戶頁讀得到小組和清單；只存小組，名字不變', async () => {
    const f = setup();
    const before = (await f.call('tester', 'GET', '/api/me/quiz-identity')).body as { identity: { name: string; group: string | null }; groupOptions: string[]; stale: boolean };
    expect(before.identity).toEqual({ name: '測試tester', group: null });
    expect(before.groupOptions).toContain('應許');
    expect(before.stale).toBe(false);
    const saved = await f.choose('tester', '應許');
    expect(saved.status).toBe(200);
    expect((saved.body as typeof before).identity).toEqual({ name: '測試tester', group: '應許' });
    // The answer page shows the same group.
    await f.setForm();
    expect(((await f.call('tester', 'GET', '/api/quiz/today')).body as { identity: unknown; groupStale: boolean })).toMatchObject({ identity: { name: '測試tester', group: '應許' }, groupStale: false });
    expect((await f.choose('tester', '不存在的小組')).status).toBe(400);
  });

  it('舊版 App 帶名字和小組一起存，照舊收', async () => {
    const f = setup();
    expect((await f.call('tester', 'PUT', '/api/me/quiz-identity', { name: '王小明', group: '應許' })).status).toBe(200);
    expect(((await f.call('tester', 'GET', '/api/me/quiz-identity')).body as { identity: unknown }).identity).toEqual({ name: '王小明', group: '應許' });
    expect((await f.call('tester', 'PUT', '/api/me/quiz-identity', { name: '', group: '應許' })).status).toBe(400);
  });

  it('清單取最近一份有小組題的表單 (不含週日、不含未來)；一份都沒有就用內建清單', async () => {
    const f = setup();
    const options = async () => ((await f.call('tester', 'GET', '/api/me/quiz-identity')).body as { groupOptions: string[] }).groupOptions;
    expect(await options()).toContain('尚未加入小組');
    f.upstream.formPage = renameGroup('應許', '應許之地');
    await f.setForm('2026-12-07');
    expect(await options()).toContain('應許之地');
    expect(await options()).not.toContain('應許');
    // Tomorrow's form and a Sunday test form do not change today's list.
    f.upstream.formPage = renameGroup('應許', '明天的名字');
    await f.setForm('2026-12-09');
    f.upstream.formPage = renameGroup('應許', '週日的名字');
    await f.setForm('2026-12-06');
    expect(await options()).toContain('應許之地');
    expect(await options()).not.toContain('明天的名字');
    expect(await options()).not.toContain('週日的名字');
  });

  it('表單改了組名：帳戶頁說請重選，送出被 QUIZ_GROUP_STALE 擋下，不會用舊名送出 (§6-4c)', async () => {
    const f = setup();
    await f.choose('tester', '應許');
    f.upstream.formPage = renameGroup('應許', '應許之地');
    await f.setForm();
    expect((await f.call('tester', 'GET', '/api/me/quiz-identity')).body).toMatchObject({ identity: { group: '應許' }, stale: true });
    expect((await f.call('tester', 'GET', '/api/quiz/today')).body).toMatchObject({ groupStale: true, identity: { group: null } });
    const sent = await f.answer('tester');
    expect(sent.status).toBe(409);
    expect((sent.body as { error: { code: string } }).error.code).toBe('QUIZ_GROUP_STALE');
    expect(f.sentBodies).toHaveLength(0);
    // Chosen again from the new list: it goes out under the new name.
    expect((await f.choose('tester', '應許')).status).toBe(400);
    expect((await f.choose('tester', '應許之地')).status).toBe(200);
    expect((await f.answer('tester')).status).toBe(200);
    expect(decodeURIComponent(f.sentBodies[0])).toContain('應許之地');
  });

  it('沒選過小組照舊是 QUIZ_GROUP_REQUIRED', async () => {
    const f = setup();
    await f.setForm();
    expect(((await f.answer('tester')).body as { error: { code: string } }).error.code).toBe('QUIZ_GROUP_REQUIRED');
  });

  it('STALE 用正在送出的那份表單判斷：提前貼明天改了組名的表單，不擋今天', async () => {
    const f = setup();
    await f.choose('tester', '應許');
    await f.setForm('2026-12-08');
    f.upstream.formPage = renameGroup('應許', '應許之地');
    await f.setForm('2026-12-09');
    f.upstream.formPage = null;
    expect((await f.answer('tester')).status).toBe(200);
  });
});

describe('組名對應：管理者貼表單時處理', () => {
  const RENAMES = '/api/admin/quiz-forms/2026-12-09/group-renames';
  const confirm = (f: ReturnType<typeof setup>, renames: unknown, member = 'admin', path = RENAMES) => f.call(member, 'PUT', path, { renames });
  type Listed = { date: string; groupOptions: string[]; groupMismatches: Array<{ name: string; members: number; renameTo: string | null; applied: boolean }> };
  const listed = async (f: ReturnType<typeof setup>, date: string) => ((await f.call('admin', 'GET', '/api/admin/quiz-forms?from=2026-12-07&to=2026-12-12')).body as { days: Listed[] }).days.find((day) => day.date === date)!;
  const pending = (f: ReturnType<typeof setup>) => f.db.db.prepare('SELECT old_name, new_name, effective_date, applied_at FROM quiz_group_renames ORDER BY effective_date').all();

  it('貼上結果列出對不上的組名和人數；按「確認對應」一次送整份，到表單那天才生效，組的歷史跟著新名字', async () => {
    const f = setup();
    for (const member of ['tester', 'm1', 'm2', 'm3', 'm4']) await f.choose(member, '應許');
    await f.choose('other', '平安');
    await f.setForm('2026-12-08');
    for (const member of ['tester', 'm1', 'm2', 'm3', 'm4']) await f.answer(member);
    f.upstream.formPage = renameGroup('應許', '應許之地');
    const pasted = await f.setForm('2026-12-09');
    const day = (pasted.body as { day: { groupOptions: string[]; groupMismatches: unknown[] } }).day;
    expect(day.groupMismatches).toEqual([{ name: '應許', members: 5, renameTo: null, applied: false }]);
    expect(day.groupOptions).toContain('應許之地');
    // A name that is not on that form is refused; so is renaming a group the form still has, a name sent twice,
    // an empty answer, and the single-name body an earlier draft of this page sent (nothing takes effect at a tap).
    expect((await confirm(f, [{ from: '應許', to: '不存在' }])).status).toBe(400);
    expect((await confirm(f, [{ from: '平安', to: '應許之地' }])).status).toBe(400);
    expect((await confirm(f, [{ from: '應許', to: '應許之地' }, { from: '應許', to: null }])).status).toBe(400);
    expect((await confirm(f, [])).status).toBe(400);
    expect((await f.call('admin', 'PUT', RENAMES, { from: '應許', to: '應許之地' })).status).toBe(400);
    expect((await confirm(f, [{ from: '應許', to: '應許之地' }], 'tester')).status).toBe(403);
    expect(pending(f)).toEqual([]);
    expect((await confirm(f, [{ from: '應許', to: '應許之地' }])).status).toBe(200);
    // Not before the form's day.
    expect((await f.call('tester', 'GET', '/api/me/quiz-identity')).body).toMatchObject({ identity: { group: '應許' } });
    expect((await f.group('tester', 'side=group&month=2026-12')).body).toMatchObject({ groupName: '應許', todayReaders: 5 });
    // On the day: everyone in the group has the new name, nobody is asked to choose again, and the group keeps its past.
    f.at('2026-12-09T02:00:00Z');
    expect((await f.call('tester', 'GET', '/api/me/quiz-identity')).body).toMatchObject({ identity: { group: '應許之地' }, stale: false });
    expect((await f.call('m1', 'GET', '/api/quiz/today')).body).toMatchObject({ groupStale: false, identity: { group: '應許之地' } });
    expect((await f.group('tester', 'side=group&month=2026-12')).body).toMatchObject({ groupName: '應許之地', yesterdayReaders: 5 });
    expect((await f.call('other', 'GET', '/api/me/quiz-identity')).body).toMatchObject({ identity: { group: '平安' } });
  });

  it('一次送整份：兩個舊名一起存；其中一個不合格就整份不存', async () => {
    const f = setup();
    await f.choose('tester', '應許'); await f.choose('other', '平安');
    f.upstream.formPage = formPage((items) => { items[1][4][0][1] = items[1][4][0][1].map((option: string[]) => option[0] === '應許' ? ['應許之地', ...option.slice(1)] : option[0] === '平安' ? ['平安之家', ...option.slice(1)] : option); });
    await f.setForm('2026-12-09');
    expect((await confirm(f, [{ from: '應許', to: '應許之地' }, { from: '平安', to: '不存在' }])).status).toBe(400);
    expect(pending(f)).toEqual([]);
    expect((await confirm(f, [{ from: '應許', to: '應許之地' }, { from: '平安', to: null }])).status).toBe(200);
    expect(pending(f)).toMatchObject([{ old_name: '應許', new_name: '應許之地', applied_at: null }]);
    expect((await confirm(f, [{ from: '應許', to: null }, { from: '平安', to: '平安之家' }])).status).toBe(200);
    expect(pending(f)).toMatchObject([{ old_name: '平安', new_name: '平安之家', applied_at: null }]);
  });

  it('「先不改」(to: null) 拿掉對應：那些人到那天看到請重選', async () => {
    const f = setup();
    await f.choose('tester', '應許');
    f.upstream.formPage = renameGroup('應許', '應許之地');
    await f.setForm('2026-12-09');
    await confirm(f, [{ from: '應許', to: '應許之地' }]);
    expect((await confirm(f, [{ from: '應許', to: null }])).status).toBe(200);
    f.at('2026-12-09T02:00:00Z');
    expect((await f.call('tester', 'GET', '/api/me/quiz-identity')).body).toMatchObject({ identity: { group: '應許' }, stale: true });
  });

  it('已生效的對應再改：409 GROUP_RENAME_APPLIED，什麼都不變；送一樣的不算改', async () => {
    const f = setup();
    await f.choose('tester', '應許'); await f.choose('other', '平安');
    f.upstream.formPage = formPage((items) => { items[1][4][0][1] = items[1][4][0][1].map((option: string[]) => option[0] === '應許' ? ['應許之地', ...option.slice(1)] : option[0] === '平安' ? ['平安之家', ...option.slice(1)] : option); });
    await f.setForm('2026-12-08'); // today's form: the answer takes effect at once
    const today = '/api/admin/quiz-forms/2026-12-08/group-renames';
    expect((await confirm(f, [{ from: '應許', to: '應許之地' }], 'admin', today)).status).toBe(200);
    expect((await f.call('tester', 'GET', '/api/me/quiz-identity')).body).toMatchObject({ identity: { group: '應許之地' } });
    for (const to of ['平安之家', null]) {
      // The whole answer is refused, the other name in it included.
      const reply = await confirm(f, [{ from: '應許', to }, { from: '平安', to: '平安之家' }], 'admin', today);
      expect(reply.status).toBe(409);
      expect(reply.body).toMatchObject({ error: { code: 'GROUP_RENAME_APPLIED' } });
    }
    expect(pending(f)).toMatchObject([{ old_name: '應許', new_name: '應許之地' }]);
    expect((await f.call('tester', 'GET', '/api/me/quiz-identity')).body).toMatchObject({ identity: { group: '應許之地' } });
    expect((await f.call('other', 'GET', '/api/me/quiz-identity')).body).toMatchObject({ identity: { group: '平安' } });
    expect((await confirm(f, [{ from: '應許', to: '應許之地' }, { from: '平安', to: '平安之家' }], 'admin', today)).status).toBe(200);
    expect((await f.call('other', 'GET', '/api/me/quiz-identity')).body).toMatchObject({ identity: { group: '平安之家' } });
  });

  it('重貼或拿掉那天的表單：那天還沒生效的對應一起刪掉，已生效的留著', async () => {
    const f = setup();
    await f.choose('tester', '應許'); await f.choose('other', '平安');
    f.upstream.formPage = renameGroup('平安', '平安之家');
    await f.setForm('2026-12-08');
    await confirm(f, [{ from: '平安', to: '平安之家' }], 'admin', '/api/admin/quiz-forms/2026-12-08/group-renames'); // applied today
    f.upstream.formPage = renameGroup('應許', '應許之地');
    await f.setForm('2026-12-09');
    await confirm(f, [{ from: '應許', to: '應許之地' }]);
    await f.setForm('2026-12-10');
    await confirm(f, [{ from: '應許', to: '應許之地' }], 'admin', '/api/admin/quiz-forms/2026-12-10/group-renames');
    expect(pending(f)).toHaveLength(3);
    // Pasted again, now with another name: the answer given for the earlier paste is gone, and asked again.
    f.upstream.formPage = renameGroup('應許', '應許新名');
    const again = (await f.setForm('2026-12-09')).body as { day: { groupMismatches: unknown[] } };
    expect(again.day.groupMismatches).toContainEqual({ name: '應許', members: 1, renameTo: null, applied: false });
    expect(pending(f)).toMatchObject([{ old_name: '平安', effective_date: '2026-12-08' }, { old_name: '應許', effective_date: '2026-12-10' }]);
    // Taken off: the same.
    expect((await f.call('admin', 'DELETE', '/api/admin/quiz-forms/2026-12-10')).status).toBe(200);
    expect(pending(f)).toMatchObject([{ old_name: '平安', effective_date: '2026-12-08' }]);
    expect((pending(f)[0] as { applied_at: string | null }).applied_at).not.toBeNull();
    await f.call('admin', 'DELETE', '/api/admin/quiz-forms/2026-12-08');
    expect(pending(f)).toHaveLength(1);
    f.at('2026-12-10T02:00:00Z');
    expect((await f.call('tester', 'GET', '/api/me/quiz-identity')).body).toMatchObject({ identity: { group: '應許' } });
  });

  it('生效時再驗一次：新名字已經不在那天表單的選項裡就不套用，記一筆 log，對應拿掉重問', async () => {
    const f = setup();
    await f.choose('tester', '應許');
    f.upstream.formPage = renameGroup('應許', '應許之地');
    await f.setForm('2026-12-09');
    await confirm(f, [{ from: '應許', to: '應許之地' }]);
    // The teachers edit the form after it was pasted; the server reads it again when the day is opened (not a paste).
    const row = f.db.db.prepare("SELECT form_json FROM quiz_forms WHERE task_date = '2026-12-09'").get() as { form_json: string };
    const form = JSON.parse(row.form_json) as { groupOptions: string[] };
    form.groupOptions = form.groupOptions.map((name) => name === '應許之地' ? '應許新名' : name);
    f.db.db.prepare("UPDATE quiz_forms SET form_json = ? WHERE task_date = '2026-12-09'").run(JSON.stringify(form));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      f.at('2026-12-09T02:00:00Z');
      expect((await f.call('tester', 'GET', '/api/me/quiz-identity')).body).toMatchObject({ identity: { group: '應許' }, stale: true });
      await f.call('tester', 'GET', '/api/me/quiz-identity');
      expect(warn.mock.calls.filter((call) => String(call[0]).startsWith('QUIZ_GROUP_RENAME_SKIPPED'))).toEqual([['QUIZ_GROUP_RENAME_SKIPPED date=2026-12-09 reason=NEW_NAME_NOT_ON_FORM']]);
    } finally { warn.mockRestore(); }
    expect(pending(f)).toEqual([]);
    expect((await listed(f, '2026-12-09')).groupMismatches).toEqual([{ name: '應許', members: 1, renameTo: null, applied: false }]);
  });

  it('清單一併回每天對不上的組名和已存的對應：離開再回來還看得到、還能答；過去的日子只留已生效的', async () => {
    const f = setup();
    await f.choose('tester', '應許'); await f.choose('other', '平安');
    await f.setForm('2026-12-07'); // yesterday's form, with the old names
    f.upstream.formPage = formPage((items) => { items[1][4][0][1] = items[1][4][0][1].map((option: string[]) => option[0] === '應許' ? ['應許之地', ...option.slice(1)] : option[0] === '平安' ? ['平安之家', ...option.slice(1)] : option); });
    await f.setForm('2026-12-09');
    expect(await listed(f, '2026-12-09')).toMatchObject({ groupMismatches: [{ name: '平安', members: 1, renameTo: null, applied: false }, { name: '應許', members: 1, renameTo: null, applied: false }] });
    expect((await listed(f, '2026-12-09')).groupOptions).toContain('應許之地');
    await confirm(f, [{ from: '應許', to: '應許之地' }, { from: '平安', to: null }]);
    expect((await listed(f, '2026-12-09')).groupMismatches).toEqual([{ name: '平安', members: 1, renameTo: null, applied: false }, { name: '應許', members: 1, renameTo: '應許之地', applied: false }]);
    // A day with no form has nothing to answer.
    expect(await listed(f, '2026-12-10')).toMatchObject({ url: null, groupOptions: [], groupMismatches: [] });
    f.at('2026-12-09T02:00:00Z');
    await f.call('tester', 'GET', '/api/me/quiz-identity');
    expect((await listed(f, '2026-12-09')).groupMismatches).toEqual([{ name: '平安', members: 1, renameTo: null, applied: false }, { name: '應許', members: 0, renameTo: '應許之地', applied: true }]);
    // An earlier day's form is not asked about the names of today (its day is over); what took effect on it stays.
    expect((await listed(f, '2026-12-07')).groupMismatches).toEqual([]);
    f.at('2026-12-10T02:00:00Z');
    expect((await listed(f, '2026-12-09')).groupMismatches).toEqual([{ name: '應許', members: 0, renameTo: '應許之地', applied: true }]);
  });
});

describe('一起答題：只寫人數', () => {
  it('隱私下限只有一處：扣掉我自己，青年和全教會要還有 2 人，小組要還有 3 人', () => {
    expect(publicCount(2, false)).toBe(2);
    expect(publicCount(2, true)).toBeNull();
    expect(publicCount(3, true)).toBe(3);
    expect(publicCount(3, false, 'group')).toBe(3);
    expect(publicCount(3, true, 'group')).toBeNull();
    expect(publicCount(4, true, 'group')).toBe(4);
    expect(publicCount(0, false)).toBeNull();
  });

  it('固定 10 人小組：小組、青年、全教會三邊都有數字；沒有小組總人數、評比、獎品 (§6-3)', async () => {
    const f = setup();
    const ten = ['tester', ...MEMBERS.slice(3, 12)];
    for (const member of ten) await f.choose(member, '應許');
    await f.choose('other', '平安');
    f.db.db.prepare("INSERT INTO member_affiliations (member_id, congregation, chosen_at) VALUES ('other', 'main', '2026-12-01T00:00:00Z') ON CONFLICT(member_id) DO UPDATE SET congregation = 'main'").run();
    await f.setForm();
    for (const member of [...ten.slice(0, 7), 'other']) await f.answer(member);
    const mine = (await f.group('tester', 'side=group&month=2026-12')).body;
    expect(mine).toMatchObject({ scope: 'group', groupName: '應許', metric: 'quiz', todayReaders: 7, monthReads: 7, prizes: [], qualifyingDays: 0, myDaysThisMonth: 0, busiest: null });
    expect(JSON.stringify(mine)).not.toMatch(/10|rank|rate|grade|members/);
    expect((await f.group('tester', 'side=youth&month=2026-12')).body).toMatchObject({ scope: 'youth', todayReaders: 7, myGroup: '應許' });
    expect((await f.group('tester', 'side=main&month=2026-12')).body).toMatchObject({ scope: 'main', todayReaders: 8 });
    expect((await f.group('tester', 'side=all&month=2026-12')).body).toMatchObject({ scope: 'main', todayReaders: 8 });
  });

  it('小組那天扣掉我不到 3 人：不給數字，也不進當月人次 (§6-4a)', async () => {
    const f = setup();
    for (const member of ['tester', 'm1', 'm2', 'm3']) await f.choose(member, '應許');
    await f.setForm();
    for (const member of ['tester', 'm1', 'm2']) await f.answer(member);
    // Three answered, I am one of them: two others, under the group's floor.
    expect((await f.group('tester', 'side=group&month=2026-12')).body).toMatchObject({ todayReaders: null, monthReads: 0 });
    // Somebody in the group who has not answered sees three others: shown.
    expect((await f.group('m3', 'side=group&month=2026-12')).body).toMatchObject({ todayReaders: 3, monthReads: 3 });
    await f.answer('m3');
    // Everybody answered: shown like any other day once over the floor.
    expect((await f.group('tester', 'side=group&month=2026-12')).body).toMatchObject({ todayReaders: 4 });
    // 青年 needs two others.
    expect((await f.group('tester', 'side=youth&month=2026-12')).body).toMatchObject({ todayReaders: 4 });
  });

  it('有人換組：舊組過去的數字不變，他的那一天不會跟著走 (§6-4a)', async () => {
    const f = setup();
    for (const member of ['tester', 'm1', 'm2', 'm3', 'm4']) await f.choose(member, '應許');
    for (const member of ['m5', 'm6', 'm7', 'm8']) await f.choose(member, '平安');
    await f.setForm();
    for (const member of ['tester', 'm1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8']) await f.answer(member);
    expect((await f.group('tester', 'side=group&month=2026-12')).body.todayReaders).toBe(5);
    expect((await f.group('m5', 'side=group&month=2026-12')).body.todayReaders).toBe(4);
    await f.choose('m4', '平安');
    f.at('2026-12-09T02:00:00Z');
    // 應許 still had five that day; 平安 still four. m4 now looks at 平安 and has no answer of their own in it.
    expect((await f.group('tester', 'side=group&month=2026-12')).body.yesterdayReaders).toBe(5);
    expect((await f.group('m5', 'side=group&month=2026-12')).body.yesterdayReaders).toBe(4);
    expect((await f.group('m4', 'side=group&month=2026-12')).body).toMatchObject({ groupName: '平安', yesterdayReaders: 4 });
    // The member's own points went with them.
    expect(((await f.call('m4', 'GET', '/api/me/score-history')).body as { quiz: { months: Array<{ points: number }> } }).quiz.months.at(-1)!.points).toBe(18);
  });

  // 小組那一格拿掉 (光佑 2026-12-14): auto is my own side even with a small group; side=group stays for an older app.
  it('第一次載入 side=auto：給自己那一邊 (有小組也一樣)；一個請求', async () => {
    const f = setup();
    expect((await f.group('tester', 'side=auto&month=2026-12')).body).toMatchObject({ scope: 'youth', metric: 'quiz' });
    f.db.db.prepare("INSERT INTO member_affiliations (member_id, congregation, chosen_at) VALUES ('other', 'main', '2026-12-01T00:00:00Z') ON CONFLICT(member_id) DO UPDATE SET congregation = 'main'").run();
    expect((await f.group('other', 'side=auto&month=2026-12')).body).toMatchObject({ scope: 'main' });
    await f.choose('tester', '應許');
    expect((await f.group('tester', 'side=auto&month=2026-12')).body).toMatchObject({ scope: 'youth' });
    expect((await f.group('tester', 'side=group&month=2026-12')).body).toMatchObject({ scope: 'group', groupName: '應許' });
    // Asked for by name without having one: said so.
    const none = await f.group('other', 'side=group&month=2026-12');
    expect(none.status).toBe(404);
    expect(none.body.error!.code).toBe('NO_SMALL_GROUP');
    expect((await f.group('tester', 'side=nowhere&month=2026-12')).status).toBe(400);
  });

  it('舊版請求 (不帶 side)：行為不變，不會收到 group', async () => {
    const f = setup();
    for (const member of ['tester', 'm1', 'm2', 'm3']) await f.choose(member, '應許');
    await f.setForm();
    for (const member of ['tester', 'm1']) await f.answer(member);
    for (const query of ['month=2026-12', 'month=2026-12&congregation=main', 'month=2026-12&congregation=youth']) {
      const old = (await f.group('tester', query)).body;
      expect(old.scope === 'main' || old.scope === 'youth').toBe(true);
      expect(old).not.toHaveProperty('groupName');
      // The floor of the app before: two answered, shown (the viewer is not left out).
      expect(old).toMatchObject({ metric: 'quiz', todayReaders: 2 });
      // 青年 still carries its prizes, as before.
      if (old.scope === 'youth') expect(old.prizes.length).toBeGreaterThan(0);
    }
  });

  it('走勢的日子：週一到週六，週日不列；今天和昨天跨月也讀得到', async () => {
    const f = setup({ now: '2026-12-01T02:00:00Z' });
    for (const member of ['tester', 'm1', 'm2', 'm3', 'm4']) await f.choose(member, '應許');
    f.at('2026-11-30T02:00:00Z');
    await f.setForm();
    for (const member of ['m1', 'm2', 'm3', 'm4']) await f.answer(member);
    f.at('2026-12-01T02:00:00Z');
    const december = (await f.group('tester', 'side=group&month=2026-12')).body;
    expect(december).toMatchObject({ yesterdayReaders: 4, todayReaders: null, monthReads: 0 });
    expect(december.days).toEqual([{ date: '2026-12-01', readers: null }]);
    const november = (await f.group('tester', 'side=group&month=2026-11')).body;
    expect(november.days).toHaveLength(25); // 30 days, 5 Sundays
    expect(november.days.some((day) => new Date(`${day.date}T12:00:00Z`).getUTCDay() === 0)).toBe(false);
    expect(november.days.at(-1)).toEqual({ date: '2026-11-30', readers: 4 });
    expect(november.monthReads).toBe(4);
  });
});

describe('積分卡：答題積分併在 score-history', () => {
  it('有答題權限才有 quiz 欄位；每天累積、每月分數、答了幾天、幾天有題目', async () => {
    const f = setup({ testers: ['tester', 'admin'], now: '2026-12-07T02:00:00Z' });
    await f.choose('tester', '應許');
    await f.setForm('2026-12-07');
    await f.answer('tester');
    f.at('2026-12-08T02:00:00Z');
    await f.setForm('2026-12-08');
    f.at('2026-12-09T02:00:00Z');
    await f.setForm('2026-12-09');
    await f.answer('tester');
    const mine = (await f.call('tester', 'GET', '/api/me/score-history')).body as { from: string; points: number[]; quiz: { points: number[]; months: unknown[] } };
    // The same days as the reading line (the plan's first day to today), so the two can share one chart.
    expect(mine.quiz.points).toHaveLength(mine.points.length);
    expect(mine.quiz.points.slice(-4)).toEqual([0, 18, 18, 36]);
    expect(mine.quiz.points.slice(0, -3).every((value) => value === 0)).toBe(true);
    expect(mine.quiz.months.at(-1)).toEqual({ month: '2026-12', points: 36, answeredDays: 2, formDays: 3 });
    // A member without 答題 gets the answer exactly as before.
    expect((await f.call('other', 'GET', '/api/me/score-history')).body).not.toHaveProperty('quiz');
  });
});

describe('週日試答 (暫時，只有測試者)', () => {
  it('測試者週日有測試表單就能答、送出、看到分數；紀錄不進任何統計 (§6-5)', async () => {
    const f = setup({ testers: ['tester', 'admin', 'm1', 'm2', 'm3', 'm4'], now: '2026-12-13T02:00:00Z' });
    for (const member of ['tester', 'm1', 'm2', 'm3', 'm4']) await f.choose(member, '應許');
    // No test form yet: Sunday as always.
    expect((await f.call('tester', 'GET', '/api/quiz/today')).body).toMatchObject({ state: 'rest' });
    expect((await f.setForm('2026-12-13')).status).toBe(200);
    expect(((await f.call('admin', 'GET', '/api/admin/quiz-forms?from=2026-12-07&to=2026-12-13')).body as { days: Array<{ date: string }> }).days.map((day) => day.date)).toContain('2026-12-13');
    expect((await f.call('tester', 'GET', '/api/quiz/today')).body).toMatchObject({ state: 'open' });
    expect((await f.call('tester', 'GET', '/api/quiz/status')).body).toMatchObject({ waiting: true });
    for (const member of ['tester', 'm1', 'm2', 'm3', 'm4']) expect((await f.answer(member)).status).toBe(200);
    expect((await f.call('tester', 'GET', '/api/quiz/today')).body).toMatchObject({ state: 'done', result: { score: 18, maxScore: 20 } });
    // In no number: points, days, days with questions, 一起答題.
    const history = (await f.call('tester', 'GET', '/api/me/score-history')).body as { quiz: { points: number[]; months: unknown[] } };
    expect(history.quiz.points.at(-1)).toBe(0);
    expect(history.quiz.months.at(-1)).toEqual({ month: '2026-12', points: 0, answeredDays: 0, formDays: 0 });
    expect((await f.call('tester', 'GET', '/api/me/quiz-summary?month=2026-12')).body).toMatchObject({ quizPoints: 0, quizDays: 0, formDays: 0 });
    for (const side of ['group', 'youth', 'main']) {
      const view = (await f.group('tester', `side=${side}&month=2026-12`)).body;
      expect(view).toMatchObject({ todayReaders: null, monthReads: 0 });
      expect(view.days.find((day) => day.date === '2026-12-13')).toBeUndefined();
    }
    expect((await f.group('tester', 'month=2026-12&congregation=main')).body).toMatchObject({ todayReaders: null });
  });

  it('非測試者週日仍是「主日沒有題目」，也不能送出', async () => {
    const f = setup({ testers: ['tester', 'admin'], now: '2026-12-13T02:00:00Z' });
    await f.setForm('2026-12-13');
    // 'other' has 答題 only once it is launched for everyone; then Sunday is still a rest day.
    const db = createDatabase({ members: [{ id: 'member', displayName: '一般', groupId: 'g' }] });
    databases.push(db);
    ensureQuizSchema(db.db);
    db.db.prepare("INSERT OR REPLACE INTO quiz_forms(task_date, form_url, form_json, read_at, updated_at) VALUES ('2026-12-13', ?, NULL, 0, '')").run(FORM);
    const api = createApiHandler({ db, fixtureToken: 'fixture', adminMemberIds: [], now: () => new Date('2026-12-13T02:00:00Z'), quizFetch: async () => { throw new Error('never asked'); }, quiz: { testerMemberIds: [], launched: true } });
    const call = (method: string, url: string, body?: unknown) => api({ method, url, headers: { authorization: 'Bearer fixture', 'x-qingmu-member-id': 'member', 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    expect((await call('GET', '/api/quiz/today')).body).toMatchObject({ state: 'rest' });
    expect((await call('GET', '/api/quiz/status')).body).toMatchObject({ waiting: false });
    expect(((await call('POST', '/api/quiz/2026-12-13/answers', { answers: f.answers })).body as { error: { code: string } }).error.code).toBe('QUIZ_NOT_OPEN');
  });
});

describe('效能：新查詢都走索引 (1,000 人、一年資料)', () => {
  it('小組、青年、全教會的整月人數，和一個人的答題走勢，單次 < 5 ms', () => {
    const db = createDatabase({ members: [] });
    databases.push(db);
    createApiHandler({ db, fixtureToken: 'fixture' }); // every table, as the server has them
    const groups = Array.from({ length: 25 }, (_, index) => `組${index}`);
    db.db.exec('BEGIN');
    const member = db.db.prepare("INSERT INTO members (id, display_name, group_id) VALUES (?, ?, 'g')");
    const quizMember = db.db.prepare("INSERT INTO quiz_members (member_id, join_state, form_name, small_group, updated_at) VALUES (?, 'invited', ?, ?, '')");
    const submission = db.db.prepare("INSERT INTO quiz_submissions (member_id, task_date, answers_json, score, max_score, question_count, submitted_at, small_group) VALUES (?, ?, '{}', 8, 10, 10, '', ?)");
    for (let index = 0; index < 1000; index += 1) { member.run(`p${index}`, `人${index}`); quizMember.run(`p${index}`, `人${index}`, groups[index % 25]); }
    const start = Date.parse('2026-01-01T12:00:00Z');
    for (let day = 0; day < 365; day += 1) {
      const date = new Date(start + day * 86_400_000).toISOString().slice(0, 10);
      // Seven in ten answer on a given day.
      for (let index = 0; index < 1000; index += 1) if ((index * 7 + day * 3) % 10 < 7) submission.run(`p${index}`, date, groups[index % 25]);
    }
    db.db.exec('COMMIT');
    // The quickest of fifteen: the other test files run at the same time, and a busy core says nothing about the query.
    const median = (run: () => unknown) => Math.min(...Array.from({ length: 15 }, () => { const begun = performance.now(); run(); return performance.now() - begun; }));
    const today = '2026-12-31';
    for (const side of ['group', 'youth', 'main'] as const) {
      const view = groupAnswering(db.db, 'p0', '2026-12', today, side, 'youth');
      expect('error' in view).toBe(false);
      expect(median(() => groupAnswering(db.db, 'p0', '2026-12', today, side, 'youth'))).toBeLessThan(5);
    }
    expect(quizScoreHistory(db.db, 'p0', '2026-01-01', today).points).toHaveLength(365);
    expect(median(() => quizScoreHistory(db.db, 'p0', '2026-01-01', today))).toBeLessThan(5);
    // And by plan, not by luck: neither count reads the whole table.
    const plan = (sql: string, ...values: string[]) => (db.db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...values) as Array<{ detail: string }>).map((row) => row.detail).join(' | ');
    expect(plan(`SELECT task_date, COUNT(*) FROM quiz_submissions WHERE small_group = ? AND task_date >= ? AND task_date <= ? GROUP BY task_date HAVING ${notSunday('MIN(task_date)')}`, '組0', '2026-12-01', today)).toMatch(/USING (COVERING )?INDEX idx_quiz_submissions_group_date/);
    expect(plan(`SELECT task_date, score FROM quiz_submissions WHERE member_id = ? AND task_date <= ? AND ${notSunday('task_date')}`, 'p0', today)).toMatch(/USING (PRIMARY KEY|INDEX)/);
  });
});

describe('拿掉週日試答時的清理腳本', () => {
  it('只列不刪；加 --apply 才刪週日的表單和紀錄，平日的不動', async () => {
    const { removeSundayTrial } = await import('../../scripts/quiz/remove-sunday-trial');
    const f = setup({ testers: ['tester', 'admin'], now: '2026-12-12T02:00:00Z' });
    await f.choose('tester', '應許');
    await f.setForm('2026-12-12');
    await f.answer('tester');
    f.at('2026-12-13T02:00:00Z');
    await f.setForm('2026-12-13');
    await f.answer('tester');
    expect(removeSundayTrial(f.db.db, false)).toEqual({ quiz_forms: 1, quiz_submissions: 1, quiz_send_attempts: 0 });
    expect((f.db.db.prepare('SELECT COUNT(*) AS rows FROM quiz_submissions').get() as { rows: number }).rows).toBe(2);
    expect(removeSundayTrial(f.db.db, true)).toEqual({ quiz_forms: 1, quiz_submissions: 1, quiz_send_attempts: 0 });
    expect((f.db.db.prepare('SELECT task_date FROM quiz_submissions').all() as Array<{ task_date: string }>).map((row) => row.task_date)).toEqual(['2026-12-12']);
    expect((f.db.db.prepare('SELECT task_date FROM quiz_forms').all() as Array<{ task_date: string }>).map((row) => row.task_date)).toEqual(['2026-12-12']);
    expect(removeSundayTrial(f.db.db, true)).toEqual({ quiz_forms: 0, quiz_submissions: 0, quiz_send_attempts: 0 });
  });
});
