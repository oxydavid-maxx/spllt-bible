import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { createDatabase } from '../../server/db';
import { createApiHandler } from '../../server/routes';
import type { FormFetch } from '../../server/quizForm';

// 練習表單、再答一次 (光佑 2026-12-14, 測試者才有；2027-01-01 前拿掉). Google is never reached.
const fixture = (name: string) => readFileSync(new URL(`../fixtures/quiz/${name}`, import.meta.url), 'utf8');
const PRACTICE = ['https://docs.google.com/forms/d/e/1FAIpQLSePRACTICEformAforTEST/viewform', 'https://docs.google.com/forms/d/e/1FAIpQLSePRACTICEformBforTEST/viewform'];
const databases: Array<{ close(): void }> = [];
afterEach(() => databases.splice(0).forEach((db) => db.close()));

function setup(options: { launched?: boolean; practiceForms?: string[] } = {}) {
  const db = createDatabase({ members: ['tester', 'other', 'admin'].map((id) => ({ id, displayName: `測試${id}`, groupId: 'g' })) });
  databases.push(db);
  const read: string[] = [];
  const sent: string[] = [];
  const quizFetch: FormFetch = async (url, init) => {
    if (url.includes('/viewform')) read.push(url);
    if (url.includes('/formResponse')) sent.push(String(init?.body ?? ''));
    const html = url.includes('/viewform') ? fixture('viewform.html') : url.includes('/formResponse') ? fixture('response.html') : fixture('viewscore-20.html');
    return { ok: true, status: 200, url, text: async () => html, headers: { get: () => null } };
  };
  // 2026-12-08 is a Tuesday in Taipei.
  const api = createApiHandler({ db, fixtureToken: 'fixture', adminMemberIds: ['admin'], now: () => new Date('2026-12-08T02:00:00Z'), quizFetch,
    quiz: { testerMemberIds: ['tester', 'admin'], launched: options.launched ?? false, practiceForms: options.practiceForms ?? PRACTICE } });
  const call = (memberId: string, method: string, url: string, body?: unknown) => api({ method, url, headers: { authorization: 'Bearer fixture', 'x-qingmu-member-id': memberId, 'x-qingmu-quiz-2027': '1', 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const formUrl = () => (db.db.prepare('SELECT form_url FROM quiz_forms WHERE task_date = ?').get('2026-12-08') as { form_url: string } | undefined)?.form_url ?? null;
  return { db, call, read, sent, formUrl };
}
type Day = { state: string; canRetake?: boolean; questions: unknown[] };
const answers = { '1900622195': '高大輝煌', '788504642': '三萬六千人管理耶和華殿的事' };

describe('練習表單：測試者打開沒有題目的那天，從練習表單挑一份', () => {
  it('挑的一定是練習表單之一，不是教會的表單；同一天只挑一次', async () => {
    const f = setup();
    expect(((await f.call('tester', 'GET', '/api/quiz/today')).body as Day).state).toBe('open');
    const chosen = f.formUrl();
    expect(PRACTICE.map((url) => url.replace('viewform', ''))).toContain(chosen);
    await f.call('tester', 'GET', '/api/quiz/today');
    expect(f.formUrl()).toBe(chosen);
  });

  it('管理者貼過的表單不換；上線後、沒有練習表單時都不挑', async () => {
    const pasted = setup();
    expect((await pasted.call('admin', 'PUT', '/api/admin/quiz-forms/2026-12-08', { url: 'https://docs.google.com/forms/d/e/1FAIpQLSePASTEDformIDforTEST/viewform' })).status).toBe(200);
    await pasted.call('tester', 'GET', '/api/quiz/today');
    expect(pasted.formUrl()).toBe('https://docs.google.com/forms/d/e/1FAIpQLSePASTEDformIDforTEST/');
    const launched = setup({ launched: true });
    expect(((await launched.call('tester', 'GET', '/api/quiz/today')).body as Day).state).toBe('none');
    const empty = setup({ practiceForms: [] });
    expect(((await empty.call('tester', 'GET', '/api/quiz/today')).body as Day).state).toBe('none');
  });
});

describe('再答一次 (測試)', () => {
  it('測試者答完看到 canRetake；按了清掉自己當天那筆，題目重新打開，可以再送一次', async () => {
    const f = setup();
    await f.call('tester', 'PUT', '/api/me/quiz-identity', { group: '應許' });
    await f.call('tester', 'GET', '/api/quiz/today');
    const done = (await f.call('tester', 'POST', '/api/quiz/2026-12-08/answers', { answers })).body as Day;
    expect(done).toMatchObject({ state: 'done', canRetake: true });
    // 看這週的答題 shows the practice day on purpose (the testers see the whole flow).
    expect((done as unknown as { week: { answeredDays: number } }).week.answeredDays).toBe(1);
    const open = await f.call('tester', 'POST', '/api/quiz/2026-12-08/retake', {});
    expect(open.status).toBe(200);
    expect((open.body as Day).state).toBe('open');
    expect(((await f.call('tester', 'POST', '/api/quiz/2026-12-08/answers', { answers })).body as Day).state).toBe('done');
    expect(f.sent.length).toBe(2);
    expect((f.db.db.prepare('SELECT COUNT(*) AS n FROM quiz_submissions WHERE member_id = ?').get('tester') as { n: number }).n).toBe(1);
  });

  it('非測試者沒有 canRetake，也不能清；別天也不能清', async () => {
    const f = setup();
    await f.call('admin', 'PUT', '/api/admin/quiz-forms/2026-12-08', { url: PRACTICE[0] });
    // Before launch a non-tester has no 答題 at all (404); the route's own TESTER_REQUIRED is the second lock.
    expect((await f.call('other', 'POST', '/api/quiz/2026-12-08/retake', {})).status).toBe(404);
    expect((await f.call('tester', 'POST', '/api/quiz/2026-12-07/retake', {})).status).toBe(409);
  });

  it('管理者貼的平日表單 (教會的) 不能再答：沒有 canRetake，/retake 回 409', async () => {
    const f = setup();
    await f.call('admin', 'PUT', '/api/admin/quiz-forms/2026-12-08', { url: 'https://docs.google.com/forms/d/e/1FAIpQLSePASTEDformIDforTEST/viewform' });
    await f.call('tester', 'PUT', '/api/me/quiz-identity', { group: '應許' });
    expect(((await f.call('tester', 'POST', '/api/quiz/2026-12-08/answers', { answers })).body as Day).canRetake).toBe(false);
    const refused = await f.call('tester', 'POST', '/api/quiz/2026-12-08/retake', {});
    expect(refused.status).toBe(409);
    expect((f.db.db.prepare('SELECT COUNT(*) AS n FROM quiz_submissions').get() as { n: number }).n).toBe(1);
  });
});

describe('練習的日子不進統計、不改小組清單', () => {
  // 光佑 2026-12-15: a practice day counts in the tester's own 答題積分; 一起答題 and the group list still leave it out.
  it('自己的答題積分算練習那天；一起答題不算；帳戶頁的小組清單不取練習表單', async () => {
    const f = setup();
    await f.call('tester', 'PUT', '/api/me/quiz-identity', { group: '應許' });
    await f.call('tester', 'GET', '/api/quiz/today');
    await f.call('tester', 'POST', '/api/quiz/2026-12-08/answers', { answers });
    // The fixture's score page is not read here: the score the form gave (3) is set as it would be.
    f.db.db.prepare('UPDATE quiz_submissions SET score = 3, max_score = 10').run();
    const history = (await f.call('tester', 'GET', '/api/me/score-history')).body as { quiz: { points: number[]; months: Array<{ points: number }> } };
    expect(history.quiz.points.at(-1)).toBe(3);
    const together = (await f.call('tester', 'GET', '/api/points/group?metric=quiz&side=youth&month=2026-12')).body as { monthReads: number };
    expect(together.monthReads).toBe(0);
    const groups = (await f.call('tester', 'GET', '/api/me/quiz-identity')).body as { groupOptions: string[] };
    const { SMALL_GROUPS } = await import('../../src/domain/quiz');
    expect(groups.groupOptions).toEqual([...SMALL_GROUPS]);
  });

  it('練習副本沒有我的小組：照樣送得出去 (送「尚未加入小組」或副本第一組)，不會叫我重選', async () => {
    const f = setup();
    const { SMALL_GROUPS } = await import('../../src/domain/quiz');
    const outside = SMALL_GROUPS.find((group) => group.startsWith('[青年]'))!;
    await f.call('tester', 'PUT', '/api/me/quiz-identity', { group: outside });
    const day = (await f.call('tester', 'GET', '/api/quiz/today')).body as Day & { groupStale: boolean; groupOptions: string[] };
    expect(day.groupStale).toBe(false);
    expect(day.groupOptions).not.toContain(outside);
    expect(((await f.call('tester', 'POST', '/api/quiz/2026-12-08/answers', { answers })).body as Day).state).toBe('done');
    expect(f.sent[0]).not.toContain(encodeURIComponent(outside));
  });

  it('管理者在練習的日子貼正式表單：清單標「練習：」，貼上後練習的答案清掉，測試者重新答正式的', async () => {
    const f = setup();
    await f.call('tester', 'PUT', '/api/me/quiz-identity', { group: '應許' });
    await f.call('tester', 'GET', '/api/quiz/today');
    await f.call('tester', 'POST', '/api/quiz/2026-12-08/answers', { answers });
    const list = (await f.call('admin', 'GET', '/api/admin/quiz-forms?from=2026-12-07&to=2026-12-12')).body as { days: Array<{ date: string; title: string | null }> };
    expect(list.days.find((day) => day.date === '2026-12-08')?.title).toMatch(/^練習：/);
    await f.call('admin', 'PUT', '/api/admin/quiz-forms/2026-12-08', { url: 'https://docs.google.com/forms/d/e/1FAIpQLSePASTEDformIDforTEST/viewform' });
    expect(((await f.call('tester', 'GET', '/api/quiz/today')).body as Day).state).toBe('open');
  });

  it('管理者拿掉練習那天的表單：練習的答案一起拿掉，不會回到統計', async () => {
    const f = setup();
    await f.call('tester', 'PUT', '/api/me/quiz-identity', { group: '應許' });
    await f.call('tester', 'GET', '/api/quiz/today');
    await f.call('tester', 'POST', '/api/quiz/2026-12-08/answers', { answers });
    await f.call('admin', 'DELETE', '/api/admin/quiz-forms/2026-12-08');
    expect((f.db.db.prepare('SELECT COUNT(*) AS n FROM quiz_submissions').get() as { n: number }).n).toBe(0);
  });

  it('讀練習副本的時候管理者剛好貼上正式表單：正式的留著，不被練習副本蓋掉', async () => {
    const db = createDatabase({ members: ['tester', 'admin'].map((id) => ({ id, displayName: id, groupId: 'g' })) });
    databases.push(db);
    const { ensureQuizSchema, fillPracticeForm, setQuizForm } = await import('../../server/quiz');
    ensureQuizSchema(db.db);
    let release!: () => void;
    const slow: FormFetch = async (url) => {
      if (url.includes('PRACTICE')) await new Promise<void>((resolve) => { release = resolve; });
      return { ok: true, status: 200, url, text: async () => fixture('viewform.html'), headers: { get: () => null } };
    };
    const now = new Date('2026-12-08T02:00:00Z');
    const filling = fillPracticeForm(db.db, slow, { testerMemberIds: ['tester'], launched: false, practiceForms: [PRACTICE[0]] }, '2026-12-08', now);
    await setQuizForm(db.db, slow, '2026-12-08', 'https://docs.google.com/forms/d/e/1FAIpQLSePASTEDformIDforTEST/viewform', now, '2026-12-08');
    release();
    await filling;
    expect(db.db.prepare('SELECT form_url, practice FROM quiz_forms WHERE task_date = ?').get('2026-12-08')).toMatchObject({ form_url: 'https://docs.google.com/forms/d/e/1FAIpQLSePASTEDformIDforTEST/', practice: 0 });
  });

  it('上線後還留著的練習日：當成沒有表單，答案一起拿掉', async () => {
    const db = createDatabase({ members: ['tester', 'other'].map((id) => ({ id, displayName: id, groupId: 'g' })) });
    databases.push(db);
    const quizFetch: FormFetch = async (url) => ({ ok: true, status: 200, url, text: async () => fixture(url.includes('/viewform') ? 'viewform.html' : url.includes('/formResponse') ? 'response.html' : 'viewscore-20.html'), headers: { get: () => null } });
    const make = (launched: boolean, iso = '2026-12-08T02:00:00Z') => createApiHandler({ db, fixtureToken: 'fixture', adminMemberIds: [], now: () => new Date(iso), quizFetch, quiz: { testerMemberIds: ['tester'], launched, practiceForms: PRACTICE } });
    const call = (api: ReturnType<typeof make>, memberId: string, method: string, url: string, body?: unknown) => api({ method, url, headers: { authorization: 'Bearer fixture', 'x-qingmu-member-id': memberId, 'x-qingmu-quiz-2027': '1', 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const before = make(false);
    await call(before, 'tester', 'PUT', '/api/me/quiz-identity', { group: '應許' });
    await call(before, 'tester', 'GET', '/api/quiz/today');
    await call(before, 'tester', 'POST', '/api/quiz/2026-12-08/answers', { answers });
    // The next day: the past practice day goes too, so it is in no one's own score after launch.
    const after = make(true, '2026-12-09T02:00:00Z');
    expect(((await call(after, 'other', 'GET', '/api/quiz/today')).body as Day).state).toBe('none');
    expect(db.db.prepare('SELECT COUNT(*) AS n FROM quiz_forms WHERE practice = 1').get()).toEqual({ n: 0 });
    expect((db.db.prepare('SELECT COUNT(*) AS n FROM quiz_submissions').get() as { n: number }).n).toBe(0);
  });

  it('練習答案送出途中管理者貼上正式表單：那筆練習答案不留，正式的照樣能答', async () => {
    const db = createDatabase({ members: ['tester', 'admin'].map((id) => ({ id, displayName: id, groupId: 'g' })) });
    databases.push(db);
    const gate: { release: (() => void) | null } = { release: null }; let hold = true;
    const quizFetch: FormFetch = async (url) => {
      if (url.includes('/formResponse') && hold) { hold = false; await new Promise<void>((resolve) => { gate.release = resolve; }); }
      return { ok: true, status: 200, url, text: async () => fixture(url.includes('/viewform') ? 'viewform.html' : url.includes('/formResponse') ? 'response.html' : 'viewscore-20.html'), headers: { get: () => null } };
    };
    const api = createApiHandler({ db, fixtureToken: 'fixture', adminMemberIds: ['admin'], now: () => new Date('2026-12-08T02:00:00Z'), quizFetch, quiz: { testerMemberIds: ['tester', 'admin'], launched: false, practiceForms: PRACTICE } });
    const call = (memberId: string, method: string, url: string, body?: unknown) => api({ method, url, headers: { authorization: 'Bearer fixture', 'x-qingmu-member-id': memberId, 'x-qingmu-quiz-2027': '1', 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    await call('tester', 'PUT', '/api/me/quiz-identity', { group: '應許' });
    await call('tester', 'GET', '/api/quiz/today');
    const sending = call('tester', 'POST', '/api/quiz/2026-12-08/answers', { answers });
    while (!gate.release) await new Promise((resolve) => setTimeout(resolve, 1));
    await call('admin', 'PUT', '/api/admin/quiz-forms/2026-12-08', { url: 'https://docs.google.com/forms/d/e/1FAIpQLSePASTEDformIDforTEST/viewform' });
    gate.release();
    expect((await sending).status).toBe(502);
    expect(((await call('tester', 'GET', '/api/quiz/today')).body as Day).state).toBe('open');
  });
});
