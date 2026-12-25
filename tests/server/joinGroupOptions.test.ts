import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { createDatabase } from '../../server/db';
import { createApiHandler } from '../../server/routes';
import type { FormFetch } from '../../server/quizForm';
import { SMALL_GROUPS } from '../../src/domain/quiz';

// 加入畫面的小組 (光佑 2026-12-13): the same list as 我的帳戶 — the latest weekday form's, otherwise the spare list
// with the three 青年 groups. Google is never reached: the pages are the test form's own, saved.
const fixture = (name: string) => readFileSync(new URL(`../fixtures/quiz/${name}`, import.meta.url), 'utf8');
const FORM = 'https://docs.google.com/forms/d/e/FORM_ID_PLACEHOLDER/';
const databases: Array<{ close(): void }> = [];
afterEach(() => databases.splice(0).forEach((db) => db.close()));

function formPage(change: (items: any[]) => void): string {
  const html = fixture('viewform.html');
  const raw = html.match(/FB_PUBLIC_LOAD_DATA_ = ([\s\S]*?);\s*<\/script>/)![1];
  const data = JSON.parse(raw);
  change(data[1][1]);
  return html.replace(raw, () => JSON.stringify(data));
}

// 2026-12-08 is a Tuesday in Taipei.
function setup() {
  const db = createDatabase({ members: ['tester', 'other', 'admin'].map((id) => ({ id, displayName: `測試${id}`, groupId: 'g' })) });
  databases.push(db);
  let formHtml: string | null = null;
  const quizFetch: FormFetch = async (url) => {
    const html = url.includes('/viewform') ? formHtml ?? fixture('viewform.html') : url.includes('/formResponse') ? fixture('response.html') : fixture('viewscore-20.html');
    return { ok: true, status: 200, url, text: async () => html, headers: { get: () => null } };
  };
  const api = createApiHandler({ db, fixtureToken: 'fixture', adminMemberIds: ['admin'], now: () => new Date('2026-12-08T02:00:00Z'), quizFetch,
    quiz: { testerMemberIds: ['tester', 'admin'], launched: false, inviteCode: 'test-only-code', inviteNeeded: true } });
  const call = (memberId: string, method: string, url: string, body?: unknown) => api({ method, url, headers: { authorization: 'Bearer fixture', 'x-qingmu-member-id': memberId, 'x-qingmu-quiz-2027': '1', 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { call, setForm: (html: string) => { formHtml = html; return call('admin', 'PUT', '/api/admin/quiz-forms/2026-12-08', { url: `${FORM}viewform?usp=sf_link` }); } };
}

describe('加入畫面和我的帳戶拿同一份小組選項', () => {
  it('沒有表單：兩邊都是備用名單，含三個青年小組', async () => {
    const f = setup();
    expect(SMALL_GROUPS).toEqual(expect.arrayContaining(['[青年] 撒母耳', '[青年] 國女二', '[青年] 哥白尼']));
    await f.call('tester', 'POST', '/api/me/join/replay');
    const join = await f.call('tester', 'GET', '/api/me/join-groups');
    expect(join.status).toBe(200);
    expect((join.body as { groupOptions: string[] }).groupOptions).toEqual([...SMALL_GROUPS]);
    // 我的帳戶 (a member with 答題) gets the very same list.
    const admin = await f.call('admin', 'GET', '/api/me/quiz-identity');
    expect((admin.body as { groupOptions: string[] }).groupOptions).toEqual([...SMALL_GROUPS]);
    // A 青年 group is accepted by the 加入 screen.
    expect((await f.call('tester', 'PUT', '/api/me/join', { name: '王小明', group: '[青年] 國女二', inviteCode: '' })).status).toBe(200);
  });

  it('有表單：兩邊都是表單的選項，表單新加的小組加入時選得到', async () => {
    const f = setup();
    expect((await f.setForm(formPage((items) => { items[1][4][0][1].push(['新小組', null, null, null, 0]); }))).status).toBe(200);
    await f.call('tester', 'POST', '/api/me/join/replay');
    const join = (await f.call('tester', 'GET', '/api/me/join-groups')).body as { groupOptions: string[] };
    const account = (await f.call('admin', 'GET', '/api/me/quiz-identity')).body as { groupOptions: string[] };
    expect(join.groupOptions).toContain('新小組');
    expect(join.groupOptions).toEqual(account.groupOptions);
    expect((await f.call('tester', 'PUT', '/api/me/join', { name: '王小明', group: '新小組', inviteCode: '' })).status).toBe(200);
  });

  it('舊版 App 的加入：備用名單上的小組照樣收、亂填的照樣擋', async () => {
    const f = setup();
    await f.setForm(formPage((items) => { items[1][4][0][1] = items[1][4][0][1].filter((option: string[]) => option[0] !== '應許'); }));
    await f.call('tester', 'POST', '/api/me/join/replay');
    // An app from before reads its built-in list: 應許 is not on today's form, yet the join goes through.
    expect((await f.call('tester', 'PUT', '/api/me/join', { name: '王小明', group: '應許', inviteCode: '' })).status).toBe(200);
    await f.call('tester', 'POST', '/api/me/join/replay');
    expect((await f.call('tester', 'PUT', '/api/me/join', { name: '王小明', group: '沒這一組', inviteCode: '' })).status).toBe(400);
  });

  it('舊版請求的回應形狀不變：profile 的 access 和加入的回應沒有多欄位', async () => {
    const f = setup();
    await f.call('tester', 'POST', '/api/me/join/replay');
    const profile = (await f.call('tester', 'GET', '/api/me/profile')).body as { access: Record<string, unknown> };
    expect(Object.keys(profile.access).sort()).toEqual(['joinState', 'previewUpdates', 'quiz', 'tabs', 'tester']);
    expect(profile).not.toHaveProperty('groupOptions');
    const joined = (await f.call('tester', 'PUT', '/api/me/join', { name: '王小明', group: '應許', inviteCode: '' })).body as Record<string, unknown>;
    expect(Object.keys(joined)).toEqual(['access']);
  });
});
