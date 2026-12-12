import { describe, expect, it } from 'vitest';
import { LEGACY_ACCESS, readMemberAccess, readQuizDay, readingOnly, shortDateLabel, SMALL_GROUPS } from '../../src/domain/quiz';
import { identityLabel, othersLine, pickedLine, scopeLine, scoreLine, submitLabel, todayLabel, weekDayLine, weekLine, wrongHeading } from '../../src/ui/quiz/quizModel';
import questions from '../fixtures/quiz/questions.json';

// 答題頁的字 (光佑 2026-12-12, mock t1–t3).
describe('答題頁的字', () => {
  it('日期、範圍、名字和小組', () => {
    expect(todayLabel('2026-12-08')).toBe('今天·12/8 (二)');
    expect(shortDateLabel('2026-12-13')).toBe('12/13 (日)');
    expect(scopeLine({ scope: '歷代志上22-24 ；提摩太後書3', questions: Array(10).fill({ id: '1', title: '', options: [] }) })).toBe('歷代志上22-24 ；提摩太後書3 · 10 題');
    expect(scopeLine({ scope: '', questions: [] })).toBe('0 題');
    expect(identityLabel({ name: '王小明', group: '應許' })).toBe('王小明 · 應許');
    expect(identityLabel({ name: '王小明', group: null })).toBe('選小組');
  });

  it('送出：全部選完直接送；還有沒選的先說幾題；失敗之後是重送', () => {
    expect(pickedLine(2, 10)).toBe('已選 2 / 10 題');
    expect(submitLabel({ picked: 10, total: 10, confirming: false, sending: false, failed: false })).toBe('送出');
    expect(submitLabel({ picked: 3, total: 10, confirming: true, sending: false, failed: false })).toBe('還有 7 題沒選，仍要送出');
    expect(submitLabel({ picked: 3, total: 10, confirming: false, sending: false, failed: true })).toBe('重送');
    expect(submitLabel({ picked: 3, total: 10, confirming: false, sending: true, failed: true })).toBe('送出中…');
  });

  it('分數照表單的滿分：20 分、10 分都一樣寫', () => {
    const wrong = [{ title: '4.', options: ['a', 'b'], chosen: 'a', correct: 'b' }];
    expect(scoreLine({ score: 18, maxScore: 20, scorePending: false, questionCount: 10, wrong })).toEqual({ score: '18', outOf: '/ 20 分' });
    expect(scoreLine({ score: 9, maxScore: 10, scorePending: false, questionCount: 10, wrong })).toEqual({ score: '9', outOf: '/ 10 分' });
    expect(scoreLine({ score: null, maxScore: null, scorePending: true, questionCount: 10, wrong: [] })).toBeNull();
    expect(wrongHeading({ score: 18, maxScore: 20, scorePending: false, questionCount: 10, wrong })).toBe('答錯 1 題');
    expect(othersLine({ score: 18, maxScore: 20, scorePending: false, questionCount: 10, wrong })).toBe('其他 9 題都答對了');
    expect(othersLine({ score: 20, maxScore: 20, scorePending: false, questionCount: 10, wrong: [] })).toBe('10 題都答對了');
    expect(othersLine({ score: null, maxScore: null, scorePending: true, questionCount: 10, wrong: [] })).toBe('');
  });

  it('週日：這週答了幾天、幾分', () => {
    expect(weekLine({ days: [], answeredDays: 5, formDays: 6, score: 98 })).toBe('這週你答了 5 / 6 天 · 98 分');
    expect(weekDayLine({ date: '2026-12-08', hasForm: true, answered: true, score: 18, maxScore: 20 })).toBe('12/8 (二)　18 / 20 分');
    expect(weekDayLine({ date: '2026-12-09', hasForm: true, answered: false, score: null, maxScore: null })).toBe('12/9 (三)　沒有答');
    expect(weekDayLine({ date: '2026-12-10', hasForm: false, answered: false, score: null, maxScore: null })).toBe('12/10 (四)　沒有題目');
  });
});

describe('我的小組', () => {
  it('跟表單「所屬小組」同一份，含「尚未加入小組」', () => {
    expect([...SMALL_GROUPS]).toEqual((questions as Array<{ title: string; options: string[] }>).find((question) => question.title === '所屬小組')!.options);
    expect(SMALL_GROUPS).toContain('尚未加入小組');
  });
});

describe('後端說這個人看得到什麼', () => {
  it('舊的後端什麼都沒說：照原來的三個分頁；管理者照舊有測試版開關', () => {
    expect(readMemberAccess(undefined)).toEqual(LEGACY_ACCESS);
    expect(readMemberAccess(null, true)).toEqual({ ...LEGACY_ACCESS, previewUpdates: true });
    expect(readMemberAccess({ joinState: 'something-new', tabs: ['reader'] })).toEqual(LEGACY_ACCESS);
    expect(readMemberAccess({ joinState: 'legacy', tabs: [] })).toEqual(LEGACY_ACCESS);
  });

  it('沒邀請碼只有讀經；有邀請碼四個分頁', () => {
    const reading = readMemberAccess({ joinState: 'reading', tabs: ['reader'], quiz: false, previewUpdates: false, tester: false });
    expect(readingOnly(reading)).toBe(true);
    const invited = readMemberAccess({ joinState: 'invited', tabs: ['announcements', 'reader', 'quiz', 'progress'], quiz: true, previewUpdates: true, tester: true });
    expect(invited).toEqual({ joinState: 'invited', tabs: ['announcements', 'reader', 'quiz', 'progress'], quiz: true, previewUpdates: true, tester: true });
    expect(readingOnly(invited)).toBe(false);
    expect(readingOnly(LEGACY_ACCESS)).toBe(false);
    // 答題 without its tab is not 答題.
    expect(readMemberAccess({ joinState: 'legacy', tabs: ['announcements', 'reader', 'progress'], quiz: true }).quiz).toBe(false);
  });

  it('讀不懂的答題回應不當成題目', () => {
    expect(readQuizDay({ state: 'open' })).toBeNull();
    expect(readQuizDay({ date: '2026-12-08', state: 'open', identity: { name: 'a', group: null }, week: {}, questions: [{ id: '1', title: 't', options: ['a', 3] }] }))
      .toMatchObject({ state: 'open', questions: [{ id: '1', title: 't', options: ['a'] }], identity: { name: 'a', group: null }, week: { answeredDays: 0, formDays: 0, score: 0, days: [] } });
  });
});
