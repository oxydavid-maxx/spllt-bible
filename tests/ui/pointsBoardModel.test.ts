import { describe, expect, it } from 'vitest';
import type { QuizPointsMonth } from '../../src/domain/quiz';
import { boardCells, boardLine, churchBars, latestFullDay, shiftBoardMonth } from '../../src/ui/gamification/pointsBoardModel';

const view: QuizPointsMonth = { month: '2027-01', today: '2027-01-06', group: '應許小組', myPoints: 25, groupPoints: 231,
  days: { '2027-01-01': { status: 'answered', score: 8 }, '2027-01-02': { status: 'open', score: null }, '2027-01-05': { status: 'answered', score: null } },
  church: [{ date: '2027-01-04', people: 63 }, { date: '2027-01-05', people: 126 }, { date: '2027-01-06', people: 10 }],
  reading: { myPoints: 50, groupPoints: 412, devotions: 1, days: { '2027-01-01': { read: true, devotion: true }, '2027-01-02': { read: true, devotion: false }, '2027-01-04': { read: false, devotion: false }, '2027-01-07': { read: false, devotion: false } } } };
const cell = (side: 'quiz' | 'reading', date: string) => boardCells('2027-01', view.today, side, view).flat().find((item) => item?.date === date);

describe('積分 in one screen (光佑 2026-12-24)', () => {
  it('starts January 2027 on a Friday and fills whole weeks', () => {
    const weeks = boardCells('2027-01', view.today, 'quiz', view);
    expect(weeks[0].map((item) => item?.day ?? null)).toEqual([null, null, null, null, null, 1, 2]);
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    expect(boardCells('2027-02', view.today, 'quiz', undefined).flat().filter(Boolean)).toHaveLength(28);
  });
  it('答題: green with the score, white where a tap goes to answer, nothing on a day without questions', () => {
    expect(cell('quiz', '2027-01-01')).toMatchObject({ state: 'done', mark: '8', canOpen: false });
    expect(cell('quiz', '2027-01-02')).toMatchObject({ state: 'open', canOpen: true });
    expect(cell('quiz', '2027-01-03')).toMatchObject({ state: 'idle', canOpen: false });
  });
  it('an answer whose score is not read yet is done, never 0', () => {
    expect(cell('quiz', '2027-01-05')).toMatchObject({ state: 'done', mark: 'check' });
    expect(cell('quiz', '2027-01-05')?.label).toContain('分數還沒讀到');
  });
  it('讀經: a leaf for the 靈修 too, and a day that has not come cannot be opened', () => {
    expect([cell('reading', '2027-01-01')?.mark, cell('reading', '2027-01-02')?.mark]).toEqual(['leaf', 'check']);
    expect([cell('reading', '2027-01-04')?.canOpen, cell('reading', '2027-01-07')?.canOpen]).toEqual([true, false]);
  });
  it('讀經: a 安息日 is not a missed day, and nothing is said about a month that is not read yet', () => {
    expect(cell('reading', '2027-01-03')).toMatchObject({ state: 'idle', canOpen: false, label: '1/3 沒有讀經進度' });
    expect(boardCells('2027-01', view.today, 'quiz', undefined).flat().find(Boolean)?.label).toContain('還在讀取');
  });
  it('says how the month is going, and where to choose a small group', () => {
    expect(boardLine(view, 'quiz')).toBe('1 月答了 2 天，1/1 得 8 分');
    expect(boardLine(view, 'reading')).toBe('1 月讀了 2 天，靈修 1 天');
    expect(boardLine({ ...view, today: '2027-01-01' }, 'quiz')).toBe('1 月答了 2 天，今天得 8 分');
    expect(boardLine({ ...view, group: null }, 'quiz')).toContain('選小組');
  });
  it('shows yesterday for the church, since today is still going', () => {
    expect(latestFullDay(view)).toEqual({ people: 126, label: '昨天' });
    expect(latestFullDay({ ...view, church: [{ date: '2027-01-06', people: 10 }] })).toEqual({ people: 10, label: '今天' });
    expect(latestFullDay({ ...view, church: [] })).toBeNull();
    expect(churchBars(view).map((bar) => bar.share)).toEqual([0.5, 1, 10 / 126]);
  });
  it('steps over the new year', () => expect([shiftBoardMonth('2027-01', -1), shiftBoardMonth('2026-12', 1)]).toEqual(['2026-12', '2027-01']));
});
