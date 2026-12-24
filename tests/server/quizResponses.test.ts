import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDatabase } from '../../server/db';
import { createApiHandler } from '../../server/routes';
import { createQuizRefresh, formLinksIn, markPosted, NAME_MARK } from '../../server/quizResponses';

/** 答題 2027 (光佑 2026-12-24): the church's form is the only system; answers from LINE and from the app are the same rows. */
const databases: Array<{ close: () => void }> = [];
afterEach(() => databases.splice(0).forEach((database) => database.close()));
const url = (key: string) => `https://docs.google.com/forms/d/e/${key}/`;
const GROUPS = ['應許小組', '晨光小組'];
type Answer = [name: string, group: string, score: number | null, at?: string];

function setup(today = '2027-01-06') {
  const database = createDatabase({ members: [{ id: 'me', displayName: '光佑', groupId: 'g' }, { id: 'other', displayName: '小華', groupId: 'g' }] });
  databases.push(database);
  const asked = vi.fn(async (_date: string) => undefined), opened = vi.fn();
  const api = createApiHandler({ db: database, fixtureToken: 't', formRegistrationKey: 'k', now: () => new Date(`${today}T04:00:00Z`), quiz: { launched: true, testerMemberIds: ['me', 'other'] }, quizRefresh: asked, onQuizOpenedByAnswers: opened });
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
    expect(month.church).toEqual([{ date: '2027-01-04', people: 3 }, { date: '2027-01-05', people: 2 }, { date: '2027-01-06', people: 1 }]);
    expect(JSON.stringify(month)).not.toContain('王媽媽');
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

  it('lists everyone by small group for the leaders, only for the owner’s script', async () => {
    const { database, push, api } = setup();
    await push('2027-01-04', [['光佑', '應許小組', 8], ['王媽媽', '應許小組', 10]]); await push('2027-01-05', [['光佑', '應許小組', 9]]);
    for (const date of ['2027-01-04', '2027-01-05']) markPosted(database.db, url(`F${date}`), new Date());
    const stats = (secret: string) => api({ method: 'POST', url: '/api/integrations/quiz-stats', headers: { 'x-qingmu-registration-key': secret }, body: '{}' });
    expect((await stats('k')).body).toMatchObject({ rows: [{ group: '應許小組', name: '光佑', days: 2, points: 17 }, { group: '應許小組', name: '王媽媽', days: 1, points: 10 }] });
    expect((await stats('no')).status).toBe(401);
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
  });
});
