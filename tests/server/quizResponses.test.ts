import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDatabase } from '../../server/db';
import { createApiHandler } from '../../server/routes';
import { createQuizRefresh, formLinksIn, markPosted, NAME_MARK, openFromLink, titleDate, optionFor, memberSince, readFormFacts, renameGroupPlaces } from '../../server/quizResponses';

/** 答題 2027 (光佑 2026-12-24): the church's form is the only system; answers from LINE and from the app are the same rows. */
const databases: Array<{ close: () => void }> = [];
afterEach(() => databases.splice(0).forEach((database) => database.close()));
const url = (key: string) => `https://docs.google.com/forms/d/e/${key}/`;
const GROUPS = ['應許小組', '晨光小組'];
type Answer = [name: string, group: string, score: number | null, at?: string];

function setup(today = '2027-01-06', page: (url: string) => Promise<unknown> = async () => { throw new Error('offline'); }) {
  const database = createDatabase({ members: [{ id: 'me', displayName: '光佑', groupId: 'g' }, { id: 'other', displayName: '小華', groupId: 'g' }] });
  databases.push(database);
  const asked = vi.fn(async (_date: string) => undefined), opened = vi.fn();
  const api = createApiHandler({ db: database, fixtureToken: 't', formRegistrationKey: 'k', now: () => new Date(`${today}T04:00:00Z`), quiz: { launched: true, testerMemberIds: ['me', 'other'], inviteNeeded: true }, quizRefresh: asked, quizFetch: page as never, onQuizOpenedByAnswers: opened });
  const identity = database.db.prepare("INSERT INTO quiz_members(member_id, join_state, form_name, small_group, updated_at) VALUES(?, 'invited', ?, ?, '2027-01-01')");
  identity.run('me', '光佑', '應許小組'); identity.run('other', '小華', '應許小組');
  const get = async (path: string, member = 'me') => (await api({ method: 'GET', url: path, headers: { authorization: 'Bearer t', 'x-qingmu-member-id': member } })).body as Record<string, any>;
  const post = (path: string, body: unknown) => api({ method: 'POST', url: path, headers: { authorization: 'Bearer t', 'x-qingmu-member-id': 'me' }, body: JSON.stringify(body) });
  const push = (date: string, answers: Answer[], { key = `F${date}`, complete = true, secret = 'k' } = {}) => api({ method: 'POST', url: '/api/integrations/quiz-form', headers: { 'x-qingmu-registration-key': secret },
    body: JSON.stringify({ complete, form: { formId: key, title: `${date} 讀經答題`, date, publicUrl: `${url(key)}viewform`, groups: GROUPS,
      prefillUrl: `${url(key)}viewform?usp=pp_url&entry.1=${NAME_MARK}&entry.2=${encodeURIComponent(GROUPS[0])}`,
      responses: answers.map(([name, group, score, at], index) => ({ id: `${key}-${name}-${index}-${at ?? ''}`, name, group, score, maxScore: 10, at: at ?? `${date}T03:0${index % 10}:00Z` })) } }) });
  return { database, api, get, post, push, asked, opened };
}

describe('答題 2027: the church form is opened and added up', () => {
  it('stays closed until its link is posted in LINE, whichever comes first', async () => {
    const { database, get, push } = setup();
    await push('2027-01-06', []);
    expect(await get('/api/quiz/link?date=2027-01-06')).toMatchObject({ status: 'none', url: null });
    expect(markPosted(database.db, url('F2027-01-06'), new Date('2027-01-06T01:00:00Z'))).toBe('opened');
    expect(await get('/api/quiz/link?date=2027-01-06')).toMatchObject({ status: 'open' });
    expect(markPosted(database.db, url('F2027-01-05'), new Date('2027-01-05T01:00:00Z'))).toBe('waiting');
    await push('2027-01-05', []);
    expect(await get('/api/quiz/link?date=2027-01-05')).toMatchObject({ status: 'open' });
  });

  it('opens by itself at ten answers when the bot missed the post, and says so once', async () => {
    const { get, push, opened } = setup();
    const people = (count: number): Answer[] => Array.from({ length: count }, (_, index) => [`人${index}`, '晨光小組', 5]);
    await push('2027-01-06', people(9));
    expect((await get('/api/quiz/link')).status).toBe('none');
    await push('2027-01-06', people(10)); await push('2027-01-06', people(11));
    expect((await get('/api/quiz/link')).status).toBe('open');
    expect(opened.mock.calls).toEqual([['2027-01-06']]);
  });

  it('fills in my name and small group, and leaves out a group the form does not list', async () => {
    const { database, get, push } = setup();
    await push('2027-01-06', []); markPosted(database.db, url('F2027-01-06'), new Date());
    const link = new URL((await get('/api/quiz/link')).url);
    expect([link.searchParams.get('entry.1'), link.searchParams.get('entry.2')]).toEqual(['光佑', '應許小組']);
    database.db.prepare("UPDATE quiz_members SET small_group = '不在表單上' WHERE member_id = 'me'").run();
    const other = new URL((await get('/api/quiz/link')).url);
    expect([other.searchParams.get('entry.1'), other.searchParams.has('entry.2')]).toEqual(['光佑', false]);
  });

  it('adds up my days, my group and the church, with people who never opened the app', async () => {
    const { database, get, push } = setup();
    for (const [date, answers] of [
      ['2027-01-04', [['光 佑', '應許小組', 8], ['王媽媽', '應許小組', 10], ['李伯伯', '晨光小組', 7]]],
      ['2027-01-05', [['光佑', '應許小組', 9], ['光佑', '應許小組', 10, '2027-01-05T09:00:00Z'], ['光佑', '晨光小組', 3]]],
      ['2027-01-06', [['王媽媽', '應許小組', null]]],
    ] as Array<[string, Answer[]]>) { await push(date, answers); markPosted(database.db, url(`F${date}`), new Date()); }
    const month = await get('/api/quiz/points?month=2027-01');
    expect(month.days).toEqual({ '2027-01-04': { status: 'answered', score: 8 }, '2027-01-05': { status: 'answered', score: 9 }, '2027-01-06': { status: 'open', score: null } });
    expect([month.myPoints, month.groupPoints]).toEqual([17, 27]);
    expect(month.church).toEqual([{ date: '2027-01-04', people: 3 }, { date: '2027-01-05', people: 2 }]);
    expect(month.people.trend.at(-1).people).toBe(4);
    expect(JSON.stringify(month)).not.toContain('王媽媽');
  });

  it('fills in the form’s own words for a group, and the one the church answers under when several are 青年部', () => {
    const listed = ['應許小組', '[青年] 甲', '[青年] 乙', '青少'];
    expect(['[青年] 乙', '青年部', '應許'].map((group) => optionFor(listed, group))).toEqual(['[青年] 乙', '青少', '應許小組']);
    expect(optionFor(['[青年] 甲', '[青年] 乙'], '青年部')).toBeUndefined();
    // The day the church renames the option on its form, both names still find it.
    expect(['青年部', '青少'].map((group) => optionFor(['應許小組', '青年部'], group))).toEqual(['青年部', '青年部']);
  });

  it('knows the day of joining from a Google sign-in and from an Apple one', () => {
    const { database } = setup();
    const since = (at: string | number) => { database.db.exec('DROP TABLE IF EXISTS identity_bindings; CREATE TABLE identity_bindings(member_id TEXT, created_at TEXT)'); database.db.prepare('INSERT INTO identity_bindings VALUES(?, ?)').run('me', at); return memberSince(database.db, 'me', '2027'); };
    expect([since(Date.parse('2027-06-01T20:00:00Z')), since('2027-06-01T10:00:00.000Z'), since('2026-10-01T00:00:00Z')]).toEqual(['2027-06-02', '2027-06-01', '']);
  });

  it('leaves out the answers of whoever tried a 2027 form before its day', async () => {
    const { database, get, push } = setup();
    await push('2027-01-06', [['光佑', '應許小組', 3, '2026-12-24T12:00:00Z'], ['王媽媽', '應許小組', 10, '2026-12-24T12:00:00Z']]); markPosted(database.db, url('F2027-01-06'), new Date('2027-01-06T00:00:00Z'));
    expect((await get('/api/quiz/link')).status).toBe('open');
    await push('2027-01-06', [['光佑', '應許小組', 3, '2026-12-24T12:00:00Z'], ['光佑', '應許小組', 9, '2027-01-05T23:00:00Z']]);
    expect(await get('/api/quiz/link')).toMatchObject({ status: 'answered', score: 9 });
    expect((await get('/api/quiz/points?month=2027-01')).groupPoints).toBe(9);
  });

  it('counts an answer sent days early when the form was already posted in LINE, however often it is posted again', async () => {
    const { database, get, push } = setup();
    markPosted(database.db, url('F2027-01-06'), new Date('2027-01-03T10:00:00Z'));
    await push('2027-01-06', [['光佑', '應許小組', 7, '2027-01-03T13:00:00Z']]);
    markPosted(database.db, url('F2027-01-06'), new Date('2027-01-06T01:00:00Z'));
    expect(await get('/api/quiz/link')).toMatchObject({ status: 'answered', score: 7 });
  });

  it('asks Google once when everybody opens the day together', async () => {
    const { database, push } = setup();
    await push('2027-01-06', []); markPosted(database.db, url('F2027-01-06'), new Date());
    const fetchPage = vi.fn(async () => { await new Promise((done) => setTimeout(done, 5)); throw new Error('slow'); });
    await Promise.all(Array.from({ length: 50 }, () => readFormFacts(database.db, '2027-01-06', fetchPage as never, new Date())));
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });

  it('counts a late answer on its own day, and an unread score is not a zero', async () => {
    const { database, get, push } = setup();
    await push('2027-01-02', [['光佑', '應許小組', null, '2027-01-06T03:00:00Z']]); markPosted(database.db, url('F2027-01-02'), new Date());
    expect(await get('/api/quiz/link?date=2027-01-02')).toMatchObject({ status: 'answered', score: null });
    await push('2027-01-02', [['光佑', '應許小組', 6, '2027-01-06T03:00:00Z']]);
    expect(await get('/api/quiz/link?date=2027-01-02')).toMatchObject({ status: 'answered', score: 6, maxScore: 10 });
  });

  it('uses the corrected form of a day, and drops an answer deleted on the form', async () => {
    const { database, get, push } = setup();
    await push('2027-01-06', [['光佑', '應許小組', 4]]); markPosted(database.db, url('F2027-01-06'), new Date('2027-01-06T01:00:00Z'));
    await push('2027-01-06', [], { key: 'Fixed-form-of-the-day' }); markPosted(database.db, url('Fixed-form-of-the-day'), new Date('2027-01-06T02:00:00Z'));
    const kept = await get('/api/quiz/link');
    expect([kept.status, kept.score, kept.url.includes('/Fixed-form-of-the-day/')]).toEqual(['answered', 4, true]);
    await push('2027-01-06', [['光佑', '應許小組', 9]], { key: 'Fixed-form-of-the-day', complete: false });
    expect((await get('/api/quiz/link')).score).toBe(9);
    await push('2027-01-06', [], { key: 'Fixed-form-of-the-day' }); await push('2027-01-06', []);
    expect((await get('/api/quiz/link')).status).toBe('open');
  });

  it('never shows a day that has not come, and refuses a push without the key or with a broken form', async () => {
    const { database, get, push, api } = setup();
    await push('2027-01-07', []); markPosted(database.db, url('F2027-01-07'), new Date());
    expect((await get('/api/quiz/link?date=2027-01-07')).status).toBe('none');
    expect((await push('2027-01-06', [], { secret: 'wrong' })).status).toBe(401);
    expect((await api({ method: 'POST', url: '/api/integrations/quiz-form', headers: { 'x-qingmu-registration-key': 'k' }, body: JSON.stringify({ form: { formId: 'a', title: 'x', date: '2027-01-06', publicUrl: 'https://example.com/', responses: [] } }) })).status).toBe(400);
  });

  it('puts 答題 on the existing 讀經統計 pages: each member with their own year, then who answers without the app', async () => {
    const { database, push, api } = setup();
    await push('2027-01-04', [['光佑', '應許小組', 8], ['王媽媽', '應許小組', 10], ['小安', '青少', 6], ['光 佑', '豐盛小組', 5]]); await push('2027-01-05', [['光佑', '應許小組', 9]]);
    for (const date of ['2027-01-04', '2027-01-05']) markPosted(database.db, url(`F${date}`), new Date());
    const sheet = async (formOnly: boolean) => (await api({ method: 'POST', url: '/api/integrations/reward-sheet', headers: { 'x-qingmu-registration-key': 'k' }, body: JSON.stringify({ formOnly }) })).body as { readingStats: Record<'youth' | 'main', Array<Record<string, unknown>>> };
    const { readingStats } = await sheet(true);
    const all = [...readingStats.youth, ...readingStats.main];
    expect(all.filter((row) => row.name === '光佑')).toEqual([expect.objectContaining({ group: '應許小組', quizDays: 2, quizPoints: 17 })]);
    expect(all.find((row) => row.name === '光佑')).not.toHaveProperty('formOnly');
    const { main } = readingStats;
    // A namesake in another small group is not counted as the member, and says so.
    expect(main.find((row) => String(row.name).startsWith('光 佑'))).toMatchObject({ name: '光 佑 (同名，小組跟 App 不同)', group: '豐盛小組', quizDays: 1, quizPoints: 5, formOnly: true });
    expect(main.find((row) => row.name === '王媽媽')).toMatchObject({ name: '王媽媽', group: '應許小組', quizDays: 1, quizPoints: 10, formOnly: true, admin: false });
    expect(readingStats.youth.at(-1)).toMatchObject({ name: '小安', group: '青年部', quizDays: 1, quizPoints: 6, formOnly: true });
    // A script that does not say it knows such rows would give them a 管理者 box: it gets none.
    const before = (await sheet(false)).readingStats;
    expect([...before.youth, ...before.main].some((row) => 'formOnly' in row)).toBe(false);
  });

  it('reads one day again when a member comes back, once for many members', async () => {
    const { post, asked } = setup();
    await Promise.all([post('/api/quiz/link', { date: '2027-01-06' }), post('/api/quiz/link', { date: '2027-01-06' })]);
    expect(asked.mock.calls).toEqual([['2027-01-06']]);
    const failing = createQuizRefresh(async () => { throw new Error('down'); }, () => new Date(0));
    await expect(failing('2027-01-06')).resolves.toBeUndefined();
  });

  it('takes form links out of a LINE message and follows a short one', async () => {
    const fetchPage = vi.fn(async () => ({ ok: true, status: 200, url: `${url('Short-form-of-the-day')}viewform?usp=send_form`, headers: { get: () => null }, text: async () => '' }));
    expect(await formLinksIn(`平安 1/6 讀經答題 https://forms.gle/abc123 ${url('Long-form-of-the-day')}viewform`, fetchPage as never)).toEqual([url('Short-form-of-the-day'), url('Long-form-of-the-day')]);
    expect(await formLinksIn('https://example.com/forms.gle/x', fetchPage as never)).toEqual([]);
    // What a phone or the form's maker copies: a second Google account in the address, or the maker's own link.
    expect(await formLinksIn(url('Long-form-of-the-day').replace('/forms/d/', '/forms/u/1/d/') + 'viewform', fetchPage as never)).toEqual([url('Long-form-of-the-day')]);
    const asked: string[] = [];
    const slow = async (link: string) => { asked.push(link); if (asked.length === 1) throw new Error('timeout'); return { url: `${url('Short-form-of-the-day')}viewform` }; };
    expect(await formLinksIn('https://docs.google.com/forms/d/1AbCdEfGhIjKlMn/edit', slow as never)).toEqual([url('Short-form-of-the-day')]);
    expect(asked).toEqual(Array(2).fill('https://docs.google.com/forms/d/1AbCdEfGhIjKlMn/viewform'));
  });

  it('says a member has no small group yet, so the app asks once', async () => {
    const { database, get, push } = setup();
    await push('2027-01-06', []); markPosted(database.db, url('F2027-01-06'), new Date());
    expect((await get('/api/quiz/link')).needsGroup).toBe(false);
    database.db.prepare("UPDATE quiz_members SET small_group = NULL WHERE member_id = 'me'").run();
    expect((await get('/api/quiz/link')).needsGroup).toBe(true);
  });

  it('knows 豐盛 on the account is 豐盛小組 on this year’s form, in the form and in the points', async () => {
    const { database, get, push } = setup();
    database.db.prepare("UPDATE quiz_members SET small_group = '應許' WHERE member_id = 'me'").run();
    await push('2027-01-06', [['王媽媽', '應許小組', 4]]); markPosted(database.db, url('F2027-01-06'), new Date());
    expect(new URL((await get('/api/quiz/link')).url).searchParams.get('entry.2')).toBe('應許小組');
    await push('2027-01-06', [['王媽媽', '應許小組', 4], ['光佑', '應許小組', 9]]);
    expect(await get('/api/quiz/link')).toMatchObject({ status: 'answered', score: 9 });
    expect((await get('/api/quiz/points?month=2027-01')).groupPoints).toBe(13);
    expect((await get('/api/quiz/days?year=2027')).days).toEqual({ '2027-01-06': { status: 'answered', score: 9 } });
  });

  it('is not opened by one person answering ten times', async () => {
    const { get, push } = setup();
    await push('2027-01-06', Array.from({ length: 12 }, (_, index) => ['同一人', '晨光小組', 5, `2027-01-06T03:${10 + index}:00Z`] as Answer));
    expect((await get('/api/quiz/link')).status).toBe('none');
  });

  it('follows the order of the LINE messages, and a link in LINE beats a draft its answers opened', async () => {
    const { database, get, push } = setup();
    for (const key of ['First-form-of-the-day', 'Second-form-of-the-day']) await push('2027-01-06', [], { key });
    markPosted(database.db, url('Second-form-of-the-day'), new Date('2027-01-06T02:00:00Z')); markPosted(database.db, url('First-form-of-the-day'), new Date('2027-01-06T01:00:00Z'));
    expect((await get('/api/quiz/link')).url).toContain('/Second-form-of-the-day/');
    await push('2027-01-06', Array.from({ length: 10 }, (_, index) => [`人${index}`, '晨光小組', 5] as Answer), { key: 'Draft-form-of-the-day' });
    expect((await get('/api/quiz/link')).url).toContain('/Second-form-of-the-day/');
  });

  it('opens a quiz the script cannot see, without scores, and nothing else that was posted', async () => {
    const { database, get, push } = setup();
    const page = (title: string, group = '小組') => { const body: unknown[] = []; body[1] = [[1, '姓名', null, 0, [[11, null, 1]]], [2, group, null, 3, [[22, GROUPS.map((name) => [name]), 1]]], [3, '第一題', null, 2, [[33, [['甲'], ['乙']], 1]]]]; body[8] = title;
      return async () => ({ ok: true, status: 200, url: '', headers: { get: () => null }, text: async () => `<script>var FB_PUBLIC_LOAD_DATA_ = ${JSON.stringify([null, body])};</script>` }) as never; };
    expect(markPosted(database.db, url('Private-form-of-the-day'), new Date('2027-01-06T01:00:00Z'))).toBe('waiting');
    expect(await openFromLink(database.db, url('Private-form-of-the-day'), page('2027/1/6 讀經答題'), new Date('2027-01-06T01:00:00Z'))).toBe('2027-01-06');
    expect((await get('/api/quiz/link')).url).toContain('/Private-form-of-the-day/');
    expect(await openFromLink(database.db, url('Camp-form-of-the-day'), page('夏令會報名'), new Date())).toBeNull();
    expect(await openFromLink(database.db, url('Survey-form-of-the-day'), page('2027/1/6 問卷', '年齡'), new Date())).toBeNull();
    await push('2027-01-06', [['光佑', '應許小組', 7]], { key: 'Private-form-of-the-day' });
    expect(await get('/api/quiz/link')).toMatchObject({ status: 'answered', score: 7 });
    expect(['2027 01/02 讀經答題', '20270102', '夏令會 2027/1/2'].map(titleDate)).toEqual(['2027-01-02', '2027-01-02', null]);
  });

  it('counts different people for the church, once a year and once a month, and never a name', async () => {
    const { database, get, push } = setup('2027-02-03');
    for (const [date, answers] of [
      ['2027-01-04', [['光佑', '應許小組', 8], ['王媽媽', '應許小組', 10]]], ['2027-01-05', [['光佑', '應許小組', 9], ['李伯伯', '晨光小組', 7]]], ['2027-02-03', [['光佑', '應許小組', 9]]],
    ] as Array<[string, Answer[]]>) { await push(date, answers); markPosted(database.db, url(`F${date}`), new Date()); }
    const month = await get('/api/quiz/points?month=2027-02');
    expect(month.people).toEqual({ total: 3, trend: [{ date: '2027-01-04', people: 2 }, { date: '2027-01-05', people: 3 }], months: [{ month: '2027-01', people: 3 }, { month: '2027-02', people: 1 }] });
    expect(month.trend.mine).toEqual([{ date: '2027-01-04', points: 8 }, { date: '2027-01-05', points: 9 }, { date: '2027-02-03', points: 9 }]);
    // In an order the form's own list does not give away; mine is still mine, and 青年部 is last.
    expect([[...month.forest.points].sort((a, b) => b - a), month.forest.points[month.forest.mine], month.forest.points[2]]).toEqual([[36, 7, 0], 36, 0]);
    expect((await get('/api/quiz/points?month=2027-02')).forest).toEqual(month.forest);
    expect(JSON.stringify(month)).not.toMatch(/王媽媽|李伯伯|晨光/);
  });

  it('calls 青少 on the form 青年部 everywhere, and still ticks 青少 on it', async () => {
    const { database, api, get } = setup();
    const send = (answers: Answer[]) => api({ method: 'POST', url: '/api/integrations/quiz-form', headers: { 'x-qingmu-registration-key': 'k' }, body: JSON.stringify({ complete: true, form: { formId: 'Y', title: '2027 01/06 讀經答題', date: '2027-01-06', publicUrl: `${url('Youth-form-of-the-day')}viewform`,
      groups: ['應許小組', '青少', '尚未加入小組', ''], prefillUrl: `${url('Youth-form-of-the-day')}viewform?usp=pp_url&entry.1=${NAME_MARK}&entry.2=${encodeURIComponent('應許小組')}`,
      responses: answers.map(([name, group, score], index) => ({ id: `r${index}`, name, group, score, maxScore: 10, at: '2027-01-06T03:00:00Z' })) } }) });
    await send([['小明', '青少', 6]]); markPosted(database.db, url('Youth-form-of-the-day'), new Date());
    for (const saved of ['青年部', '青少', '[青年] 撒母耳']) {
      database.db.prepare("UPDATE quiz_members SET small_group = ? WHERE member_id = 'me'").run(saved);
      expect(new URL((await get('/api/quiz/link')).url).searchParams.get('entry.2')).toBe('青少');
      expect(await get('/api/quiz/points?month=2027-01')).toMatchObject({ group: '青年部', groupPoints: 6, forest: { points: [0, 6], mine: 1 } });
    }
    expect((await get('/api/me/quiz-identity')).groupOptions).toEqual(['應許小組', '青年部', '尚未加入小組']);
    // The kinds of tree were drawn once: a new group takes one nobody has, and no other group's tree changes.
    const drawn = (await get('/api/quiz/points?month=2027-01')).forest as { mine: number; kinds: number[] };
    expect(drawn.kinds).toEqual([0, 3]); // 青年部 is 梅, chosen by 光佑
    database.db.prepare("UPDATE church_forms SET groups_json = ?").run(JSON.stringify(['應許小組', '蒙愛', '青少', '尚未加入小組']));
    const later = (await get('/api/quiz/points?month=2027-01')).forest as { mine: number; kinds: number[] };
    expect([later.kinds[later.mine], [...later.kinds].sort()]).toEqual([3, [0, 1, 3]]);
    // 「其他...」 is a choice on the form and no group; two groups that hold one kind end with two.
    database.db.prepare("UPDATE church_forms SET groups_json = ?").run(JSON.stringify(['應許小組', '蒙愛', '青少', '尚未加入小組', '其他...']));
    database.db.exec("UPDATE church_facts SET value = '0' WHERE name LIKE 'tree:%'");
    const apart = (await get('/api/quiz/points?month=2027-01')).forest as { kinds: number[] };
    expect(new Set(apart.kinds).size).toBe(3); expect(apart.kinds).toHaveLength(3); expect(apart.kinds.at(-1)).toBe(3);
  });

  it('fills in 已經完成 for a day read in the app, and says when Google wants a sign-in', async () => {
    const body: unknown[] = []; body[1] = [[1, '姓名', null, 0, [[11, null, 1]]], [2, '所屬小組', null, 2, [[22, GROUPS.map((name) => [name]), 1]]], [3, '今天讀經進度已經完成了嗎?', null, 2, [[77, [['已經完成'], ['還差一點，我稍後會補完的']], 0]]], [4, '1. 第一題', null, 2, [[33, [['甲'], ['乙']], 0]]]]; body[8] = '2027 01/06 讀經答題';
    const html = `<script>var FB_PUBLIC_LOAD_DATA_ = ${JSON.stringify([null, body])};</script>`;
    const seen: string[] = []; let signIn = true;
    const { database, get, push } = setup('2027-01-06', async (asked) => { seen.push(asked); return { ok: true, status: 200, url: signIn ? 'https://accounts.google.com/v3/signin' : asked, headers: { get: () => null }, text: async () => html }; });
    await push('2027-01-06', []); markPosted(database.db, url('F2027-01-06'), new Date());
    expect(await get('/api/quiz/link')).toMatchObject({ signIn: true, readUrl: null });
    database.db.prepare("UPDATE church_forms SET facts_at = '2027-01-06T03:00:00.000Z'").run(); signIn = false;
    const open = await get('/api/quiz/link');
    expect([open.signIn, new URL(open.readUrl).searchParams.get('entry.77'), new URL(open.url).searchParams.has('entry.77')]).toEqual([false, '已經完成', false]);
    await get('/api/quiz/link');
    expect(seen).toHaveLength(2);
  });

  it('answers in a moment with a whole year of 200 answers a day', async () => {
    const { database, get } = setup('2027-12-31');
    const form = database.db.prepare("INSERT INTO church_forms(form_id, task_date, title, public_url, prefill_url, groups_json, synced_at, posted_at, posted_by) VALUES(?,?,?,?,?,?,?,?,'line')");
    const answer = database.db.prepare('INSERT INTO church_answers(form_id, response_id, task_date, name_key, name, small_group, group_key, score, max_score, answered_at) VALUES(?,?,?,?,?,?,?,?,?,?)');
    database.db.exec('BEGIN');
    for (let day = 0; day < 313; day += 1) {
      const date = new Date(Date.UTC(2027, 0, 1 + day)).toISOString().slice(0, 10), at = `${date}T01:00:00Z`;
      form.run(date, date, date, url(`Y${date}`), url(`Y${date}`), JSON.stringify(GROUPS), at, at);
      for (let person = 0; person < 200; person += 1) answer.run(date, `${date}-${person}`, date, person ? `人${person}` : '光佑', person ? `人${person}` : '光佑', '應許小組', '應許', 7, 10, at);
    }
    database.db.exec('COMMIT');
    const started = performance.now();
    const month = await get('/api/quiz/points?month=2027-10'); const points = performance.now() - started;
    await get('/api/quiz/link?date=2027-10-20'); const linkMs = performance.now() - started - points;
    await get('/api/quiz/days?year=2027'); const days = performance.now() - started - points - linkMs;
    console.log(`YEAR_OF_ANSWERS points=${points.toFixed(0)}ms link=${linkMs.toFixed(0)}ms days=${days.toFixed(0)}ms`);
    expect(month.myPoints).toBe(313 * 7);
    expect(points + linkMs + days).toBeLessThan(2_000);
  }, 30_000);
});

it('without the invitation code: the leaves one has read, and nothing of the group or the church (d13)', async () => {
  const { database, get, push } = setup();
  await push('2027-01-06', [['小華', '應許小組', 9], ['小明', '應許小組', 8]]);
  database.db.prepare("UPDATE quiz_members SET join_state = 'reading' WHERE member_id = 'me'").run();
  database.db.prepare('INSERT INTO completions VALUES(?,?,?,?,?,?,?)').run('me', 'p', '2027-01-05', 'COMPLETED', 1, 'CONFIRMED', 'x');
  expect(await get('/api/quiz/points')).toMatchObject({ group: null, days: {}, church: [], myPoints: 0, groupPoints: null, people: { total: 0 }, forest: { points: [], mine: null }, leaves: { mine: 1 } });
  expect(await get('/api/quiz/friends')).toMatchObject({ error: { code: 'INVITE_REQUIRED' } });
});

it('lets a tester answer today once more: the older answer leaves every number, the next one counts', async () => {
  const { get, push, post } = setup('2026-12-25');
  await push('2026-12-25', [['光佑', '應許小組', 3, '2026-12-25T03:00:00Z']]);
  const { database } = { database: databases.at(-1) as never as { db: import('node:sqlite').DatabaseSync } };
  markPosted(database.db, url('F2026-12-25'), new Date('2026-12-25T01:00:00Z'));
  expect(await get('/api/quiz/link')).toMatchObject({ status: 'answered', score: 3 });
  expect(((await post('/api/quiz/link/retake', {})).body as { status: string }).status).toBe('open');
  expect(await get('/api/quiz/points')).toMatchObject({ myPoints: 0 });
  await push('2026-12-25', [['光佑', '應許小組', 3, '2026-12-25T03:00:00Z'], ['光佑', '應許小組', 9, '2026-12-25T04:05:00Z']]);
  expect(await get('/api/quiz/link')).toMatchObject({ status: 'answered', score: 9 });
  const later = setup('2027-01-06');
  expect((await later.post('/api/quiz/link/retake', {})).status).toBe(409);
});

it('keeps my points when I change small group or name, and brings nobody else’s along', async () => {
  const day = async (today: string, f?: ReturnType<typeof setup>) => { const next = f ?? setup(today); return next; };
  const { database, get, push } = await day('2027-01-06');
  const change = (now: string, path: string, body: unknown) => createApiHandler({ db: database, fixtureToken: 't', now: () => new Date(now), quiz: { launched: true, testerMemberIds: ['me', 'other'], inviteNeeded: true } })({ method: 'PUT', url: path, headers: { authorization: 'Bearer t', 'x-qingmu-member-id': 'me' }, body: JSON.stringify(body) });
  await push('2027-01-04', [['光佑', '應許小組', 10], ['小華', '應許小組', 7], ['小美', '晨光小組', 9]]); markPosted(database.db, url('F2027-01-04'), new Date('2027-01-04T00:00:00Z'));
  expect((await change('2027-01-05T00:00:00Z', '/api/me/quiz-identity', { group: '晨光小組' })).status).toBe(200);
  await push('2027-01-05', [['光佑', '晨光小組', 6]]); markPosted(database.db, url('F2027-01-05'), new Date('2027-01-05T00:00:00Z'));
  // My ten points came along; the old group keeps what it had (光佑 2026-12-13).
  expect(await get('/api/quiz/points')).toMatchObject({ myPoints: 16, groupPoints: 15, days: { '2027-01-04': { score: 10 }, '2027-01-05': { score: 6 } } });
  expect(await get('/api/quiz/points', 'other')).toMatchObject({ myPoints: 7, groupPoints: 17 });
  expect(JSON.stringify(await get('/api/me/quiz-identity'))).not.toContain('former');
  // 小美's name for a day, then my own again: what 小美 answered before stays 小美's.
  const { changeQuizName, answeringAs } = await import('../../server/quiz');
  expect(changeQuizName(database.db, 'me', '小美', '2027-01-06', '2027-01-06T01:00:00.000Z')).toBe('ok');
  expect(changeQuizName(database.db, 'me', '光佑', '2027-01-06', '2027-01-06T02:00:00.000Z')).toBe('ok');
  expect(answeringAs(database.db, 'me').former).toHaveLength(3);
  expect(await get('/api/quiz/points')).toMatchObject({ myPoints: 16 });
});

it('再答一次 clears nothing when another member has the same name in the same small group', async () => {
  const { database, get, push, post } = setup('2026-12-24');
  await push('2026-12-24', [['光佑', '應許小組', 5]]); markPosted(database.db, url('F2026-12-24'), new Date('2026-12-24T00:00:00Z'));
  database.db.prepare("UPDATE quiz_members SET form_name = '光佑' WHERE member_id = 'other'").run();
  expect((await post('/api/quiz/link/retake', {})).status).toBe(409);
  expect((await get('/api/quiz/link')).score).toBe(5);
});

it('gives each member of a group a place on its tree that never changes, whoever comes or goes (光佑 2026-12-25)', async () => {
  const { database, get } = setup();
  const join = (id: string, group: string) => { database.db.prepare("INSERT OR IGNORE INTO members(id, display_name, group_id) VALUES(?, ?, 'g')").run(id, id); database.db.prepare("INSERT INTO quiz_members(member_id, join_state, small_group, updated_at) VALUES(?, 'invited', ?, 'x') ON CONFLICT(member_id) DO UPDATE SET small_group = excluded.small_group").run(id, group); };
  const tree = async () => ((await get('/api/quiz/points')) as { leaves: { places: number[]; place: number } }).leaves;
  join('early', '別組小組'); join('late', '應許小組');
  const before = await tree();
  join('early', '應許小組');
  const after = await tree();
  expect([after.place, after.places.length, Math.max(...after.places)]).toEqual([before.place, before.places.length + 1, before.places.length]);
  join('late', '別組小組');
  expect((await tree()).place).toBe(before.place);
  join('late', '應許小組');
  expect([...(await tree()).places].sort()).toEqual([...after.places].sort());
  // The group is given another name: everybody stays where they were.
  const kept = await tree();
  database.db.prepare("UPDATE quiz_members SET small_group = '新名小組' WHERE small_group = '應許小組'").run();
  renameGroupPlaces(database.db, '應許小組', '新名小組');
  expect(await tree()).toMatchObject({ places: kept.places, place: kept.place });
});
