import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDatabase } from '../../server/db';
import { answerReminderOn, ensureAnswerReminderSchema, notifyAnswersOpen, saveAnswerReminder } from '../../server/answerPush';
import { createApiHandler } from '../../server/routes';

/** 答題提醒 (光佑 2026-12-24, 第十七版 g4): once a day, only to whoever has read and not answered. */
const databases: Array<{ close: () => void }> = [];
afterEach(() => databases.splice(0).forEach((database) => database.close()));
const DATE = '2027-01-06', settings = { launched: true, testerMemberIds: ['read', 'off', 'unread', 'phone'] } as never;

function setup(posted: string | null = `${DATE}T01:00:00Z`) {
  const database = createDatabase({ members: ['read', 'off', 'unread', 'phone'].map((id) => ({ id, displayName: id, groupId: 'g' })) });
  databases.push(database);
  const api = createApiHandler({ db: database, fixtureToken: 't', now: () => new Date(`${DATE}T04:00:00Z`), quiz: settings });
  const db = database.db; ensureAnswerReminderSchema(db);
  for (const id of ['read', 'off', 'unread', 'phone']) {
    db.prepare("INSERT INTO quiz_members(member_id, join_state, form_name, small_group, updated_at) VALUES(?, 'invited', ?, '應許小組', '2027-01-01')").run(id, id);
    db.prepare("INSERT INTO device_delivery_tokens(installation_id, member_id, platform, token, created_at, updated_at) VALUES(?, ?, ?, ?, '', '')").run(id, id, id === 'phone' ? 'IOS' : 'ANDROID', `token-${id}`);
    if (id !== 'unread') db.prepare('INSERT INTO completions VALUES(?,?,?,?,?,?,?)').run(id, 'p', DATE, 'COMPLETED', 1, 'CONFIRMED', id);
  }
  return { db, api, post: () => db.prepare("INSERT INTO church_forms(form_id, task_date, title, public_url, groups_json, synced_at, posted_at) VALUES('F', ?, '答題', 'https://docs.google.com/forms/d/e/F/viewform', '[]', '', ?)").run(DATE, posted) };
}
const senders = () => ({ android: vi.fn(async (_token: string, _alert: unknown) => undefined), ios: vi.fn(async (_token: string, _alert: unknown) => undefined) });
const input = (hour = '01') => ({ date: DATE, settings, passages: '使 1–3', nowIso: `${DATE}T${hour}:00:00Z` });

describe('答題提醒', () => {
  it('tells those who have read, on both kinds of phone, once; not those who turned it off or have not read', async () => {
    const { db, post } = setup(); const to = senders(); post(); saveAnswerReminder(db, 'off', false, 'now');
    expect(await notifyAnswersOpen(db, to, input())).toEqual({ sent: 2, failed: 0 });
    expect(to.android.mock.calls.map(([token]) => token)).toEqual(['token-read']);
    expect(to.ios.mock.calls).toEqual([['token-phone', expect.objectContaining({ title: '今日答題已開放', data: expect.objectContaining({ kind: 'READING', memberId: 'phone', taskDate: DATE }) })]]);
    expect(await notifyAnswersOpen(db, to, input())).toEqual({ sent: 0, failed: 0 });
  });
  it('says nothing before the form is posted, and wakes nobody at night', async () => {
    const early = setup(null), to = senders(); early.post();
    expect(await notifyAnswersOpen(early.db, to, input())).toEqual({ sent: 0, failed: 0 });
    const night = setup(); night.post();
    expect(await notifyAnswersOpen(night.db, to, input('15'))).toEqual({ sent: 0, failed: 0 });
    expect(to.android).not.toHaveBeenCalled();
  });
  it('is on until the member turns it off on 我的帳戶', async () => {
    const { db, api } = setup(); const headers = { authorization: 'Bearer t', 'x-qingmu-member-id': 'read' }, url = '/api/me/answer-reminder';
    expect((await api({ method: 'GET', url, headers })).body).toEqual({ enabled: true });
    expect((await api({ method: 'PUT', url, headers, body: JSON.stringify({ enabled: false }) })).status).toBe(200);
    expect(answerReminderOn(db, 'read')).toBe(false);
    expect((await api({ method: 'PUT', url, headers, body: JSON.stringify({ enabled: 'no' }) })).status).toBe(400);
  });
});
