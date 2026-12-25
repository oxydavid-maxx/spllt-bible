import { afterEach, describe, expect, it } from 'vitest';
import { createDatabase } from '../../server/db';
import { createApiHandler } from '../../server/routes';
import { changeQuizName, joinMember, nameTaken, quizIdentityView, saveQuizIdentity, answeringAs } from '../../server/quiz';
import { applyQuizForm, decideOldName, oldNames, quizPointsMonth, type QuizFormPush } from '../../server/quizResponses';

// 真實姓名、改名整個換、人數不重複、LINE 舊名字、同名 (光佑 2026-12-25)。
const databases: Array<{ close(): void }> = [];
afterEach(() => databases.splice(0).forEach((db) => db.close()));
const setup = () => { const db = createDatabase({ members: ['a', 'b', 'c'].map((id) => ({ id, displayName: `成員${id}`, groupId: 'g' })) }); databases.push(db); createApiHandler({ db, fixtureToken: 'fixture', adminMemberIds: [] }); return db.db; };
type Db = ReturnType<typeof setup>;
const form = (db: Db, day: string, rows: Array<[string, string, number]>) => {
  const at = `${day}T04:00:00.000Z`;
  const push: QuizFormPush = { formId: day, date: day, title: day, publicUrl: `https://docs.google.com/forms/d/e/${day}/viewform`, prefillUrl: null, groups: ['豐盛小組', '蒙愛小組', '尚未加入小組'],
    responses: rows.map(([name, group, score], i) => ({ id: `${day}-${i}`, name, group, score, maxScore: 10, at })) };
  applyQuizForm(db, push, true, new Date(at));
  db.prepare("UPDATE church_forms SET posted_at = ?, first_posted_at = ? WHERE form_id = ?").run(`${day}T00:00:00.000Z`, `${day}T00:00:00.000Z`, day);
};
const month = (db: Db, id: string) => quizPointsMonth(db, id, answeringAs(db, id), '2027-01', '2027-01-20')!;

describe('一個人從頭到尾是同一個人', () => {
  const renamed = () => {
    const db = setup();
    joinMember(db, 'a', { name: 'LeBron James', group: '豐盛' }, true, '2027-01-01T00:00:00.000Z');
    joinMember(db, 'b', { name: '陳家安', group: '豐盛' }, true, '2027-01-01T00:00:00.000Z');
    form(db, '2027-01-05', [['LeBron James', '豐盛小組', 8], ['陳家安', '豐盛小組', 5]]);
    expect(changeQuizName(db, 'a', '王小明', '2027-01-06', '2027-01-06T00:00:00.000Z', true)).toBe('ok');
    form(db, '2027-01-07', [['王小明', '豐盛小組', 7], ['陳家安', '豐盛小組', 5]]);
    return db;
  };
  it('改名以後，以前的分數在，全教會還是兩個人', () => {
    const db = renamed(), view = month(db, 'a');
    expect(view.myPoints).toBe(15);
    expect(view.people.total).toBe(2);
    expect(view.people.months).toEqual([{ month: '2027-01', people: 2 }]);
  });
  it('換小組也還是一個人', () => {
    const db = renamed();
    saveQuizIdentity(db, 'a', { group: '蒙愛' }, '2027-01-08T00:00:00.000Z');
    form(db, '2027-01-09', [['王小明', '蒙愛小組', 6]]);
    expect(month(db, 'a').people.total).toBe(2);
    expect(month(db, 'a').myPoints).toBe(21);
  });
  it('LINE 還填舊名字：先不算，管理者說是他才算；說不是就一直不算', () => {
    const db = renamed();
    form(db, '2027-01-08', [['LeBron James', '豐盛小組', 9]]);
    expect(month(db, 'a').myPoints).toBe(15);
    expect(month(db, 'a').people.total).toBe(3);
    const [row] = oldNames(db, '2027-01-20')!;
    expect(row).toMatchObject({ from: 'LeBron James', to: '王小明', group: '豐盛', days: 1, decided: null });
    expect(decideOldName(db, row.id, true)).toBe(true);
    expect(month(db, 'a').myPoints).toBe(24);
    expect(month(db, 'a').people.total).toBe(2);
    expect(decideOldName(db, row.id, false)).toBe(true);
    expect(month(db, 'a').myPoints).toBe(15);
    expect(decideOldName(db, '999', true)).toBe(false);
    expect(decideOldName(db, row.id, 'yes')).toBe(false);
  });
  it('舊名字現在是別的會員在用：不問，也不併', () => {
    const db = renamed();
    joinMember(db, 'c', { name: 'LeBron James', group: '豐盛' }, true, '2027-01-08T00:00:00.000Z');
    form(db, '2027-01-09', [['LeBron James', '豐盛小組', 9]]);
    expect(oldNames(db, '2027-01-20')).toEqual([]);
    expect(month(db, 'a').myPoints).toBe(15);
  });
});

describe('換小組和舊名字也比對', () => {
  it('先選尚未加入小組，再換進有同名的小組：新版 App 會說，舊版照舊', async () => {
    const db = createDatabase({ members: ['a', 'b'].map((id) => ({ id, displayName: `成員${id}`, groupId: 'g' })) }); databases.push(db);
    const api = createApiHandler({ db, fixtureToken: 'fixture', adminMemberIds: [], now: () => new Date('2027-01-05T04:00:00Z'), quiz: { testerMemberIds: ['a', 'b'], launched: true } });
    joinMember(db.db, 'a', { name: '林美玲', group: '應許' }, true, '2027-01-01T00:00:00.000Z');
    joinMember(db.db, 'b', { name: '林美玲', group: '尚未加入小組' }, true, '2027-01-01T00:00:00.000Z');
    const put = (body: unknown) => api({ method: 'PUT', url: '/api/me/quiz-identity', headers: { authorization: 'Bearer fixture', 'x-qingmu-member-id': 'b', 'x-qingmu-quiz-2027': '1' }, body: JSON.stringify(body) } as never);
    const taken = await put({ group: '應許', ownName: true });
    expect(taken.status).toBe(409); expect(taken.body).toMatchObject({ error: { code: 'NAME_TAKEN' } });
    expect((await put({ group: '應許' })).status).toBe(200);
  });
  it('別人用過的名字也算有人；管理者答過的留在清單，可以改', () => {
    const db = setup();
    joinMember(db, 'a', { name: '小明', group: '豐盛' }, true, '2027-01-01T00:00:00.000Z');
    changeQuizName(db, 'a', '王小明', '2027-01-02', '2027-01-02T00:00:00.000Z', true);
    expect(nameTaken(db, 'b', '小明', '豐盛')).toBe(true);
    expect(nameTaken(db, 'a', '小明', '豐盛')).toBe(false);
    decideOldName(db, oldNames(db, '2027-01-20')[0].id, true);
    joinMember(db, 'b', { name: '小明', group: '豐盛' }, true, '2027-01-03T00:00:00.000Z');
    expect(oldNames(db, '2027-01-20')).toMatchObject([{ from: '小明', decided: true }]);
  });
});

describe('真實姓名', () => {
  it('問的那一次改成真名，不算六個月一次；之後照舊', () => {
    const db = setup();
    joinMember(db, 'a', { name: '小名', group: '豐盛' }, true, '2027-01-01T00:00:00.000Z');
    expect(changeQuizName(db, 'a', '綽號', '2027-01-02', '2027-01-02T00:00:00.000Z')).toBe('ok');
    expect(quizIdentityView(db, 'a', '2027-01-05', new Date('2027-01-05T00:00:00Z'))).toMatchObject({ nameConfirmed: false, nameChangeFrom: '2027-07-04' });
    expect(changeQuizName(db, 'a', '王小明', '2027-01-05', '2027-01-05T00:00:00.000Z', true)).toBe('ok');
    expect(quizIdentityView(db, 'a', '2027-01-05', new Date('2027-01-05T00:00:00Z'))).toMatchObject({ identity: { name: '王小明' }, nameConfirmed: true });
    expect(changeQuizName(db, 'a', '大明', '2027-01-07', '2027-01-07T00:00:00.000Z', true)).toBe('too-soon');
  });
  it('說「對」就不再問；加入時確認過的也不問', () => {
    const db = setup();
    joinMember(db, 'a', { name: '王小明', group: '豐盛' }, true, '2027-01-01T00:00:00.000Z');
    expect(changeQuizName(db, 'a', '王小明', '2027-01-02', '2027-01-02T00:00:00.000Z', true)).toBe('ok');
    expect(quizIdentityView(db, 'a', '2027-01-02').nameConfirmed).toBe(true);
    joinMember(db, 'b', { name: '陳家安', group: '豐盛' }, true, '2027-01-01T00:00:00.000Z', true);
    expect(quizIdentityView(db, 'b', '2027-01-02').nameConfirmed).toBe(true);
  });
  it('同小組同名會說；不同小組、尚未加入小組、舊版 App 不擋', () => {
    const db = setup();
    joinMember(db, 'a', { name: '王小明', group: '豐盛' }, true, '2027-01-01T00:00:00.000Z');
    joinMember(db, 'b', { name: '小名', group: '豐盛' }, true, '2027-01-01T00:00:00.000Z');
    expect(nameTaken(db, 'b', ' 王 小明', '豐盛小組')).toBe(true);
    expect(nameTaken(db, 'b', '王小明', '蒙愛')).toBe(false);
    expect(nameTaken(db, 'b', '王小明', '尚未加入小組')).toBe(false);
    expect(nameTaken(db, 'a', '王小明', '豐盛')).toBe(false);
    expect(changeQuizName(db, 'b', '王小明', '2027-01-02', '2027-01-02T00:00:00.000Z', true)).toBe('taken');
    expect(changeQuizName(db, 'b', '王小明', '2027-01-02', '2027-01-02T00:00:00.000Z')).toBe('ok');
  });
});
