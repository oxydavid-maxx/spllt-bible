import { describe, expect, it } from 'vitest';
import type { QuizPointsMonth } from '../../src/domain/quiz';
import { boardCells, boardNumbers, climbLine, fruitSizes, monthBars, niceTop, shiftBoardMonth, shortNumber, type BoardWho } from '../../src/ui/gamification/pointsBoardModel';

const view: QuizPointsMonth = { month: '2027-02', today: '2027-02-06', group: '應許小組', since: '2027-02-02', points2026: 68, myPoints: 29, groupPoints: 1231,
  days: { '2027-02-01': { status: 'open', score: null }, '2027-02-03': { status: 'answered', score: 9 }, '2027-02-04': { status: 'open', score: null }, '2027-02-05': { status: 'answered', score: null } },
  trend: { mine: [{ date: '2027-01-04', points: 8 }, { date: '2027-01-05', points: 12 }, { date: '2027-02-03', points: 9 }], group: [{ date: '2027-01-04', points: 1100 }, { date: '2027-02-03', points: 131 }] },
  church: [{ date: '2027-02-03', people: 126 }], people: { total: 214, trend: [{ date: '2027-01-04', people: 120 }, { date: '2027-02-03', people: 214 }], months: [{ month: '2027-01', people: 208 }, { month: '2027-02', people: 126 }] },
  leaves: { mine: 30, group: 90, places: [0, 1, 2], place: 0 }, forest: { points: [1231, 40], mine: 0, kinds: [9, 3] }, reading: { myPoints: 0, groupPoints: 0, devotions: 0, days: {} } };
const cell = (who: BoardWho, date: string) => boardCells('2027-02', view.today, who, view).flat().find((item) => item?.date === date);

describe('積分 第十七版 (光佑 2026-12-24)', () => {
  it('fills whole weeks, Sunday first', () => {
    const weeks = boardCells('2027-01', view.today, 'me', view);
    expect(weeks[0].map((item) => item?.day ?? null)).toEqual([null, null, null, null, null, 1, 2]);
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    expect(boardCells('2027-02', view.today, 'me', undefined).flat().find(Boolean)?.label).toContain('還在讀取');
  });
  it('我: the score when answered, a white square to go to when not, and nothing missed before joining', () => {
    expect(cell('me', '2027-02-03')).toMatchObject({ state: 'done', mark: '9' });
    expect(cell('me', '2027-02-04')).toMatchObject({ state: 'open', mark: '', canOpen: true });
    expect(cell('me', '2027-02-05')).toMatchObject({ state: 'done', mark: 'check', label: expect.stringContaining('分數還沒讀到') });
    expect(cell('me', '2027-02-01')).toMatchObject({ state: 'idle', canOpen: true });
    expect(cell('me', '2027-02-02')).toMatchObject({ state: 'idle', canOpen: false });
  });
  it('小組 is points and 全教會 is people, in the squares as in the number', () => {
    expect([cell('group', '2027-02-03')?.mark, cell('church', '2027-02-03')?.mark, cell('church', '2027-02-04')?.state]).toEqual(['131', '126', 'idle']);
    expect(boardNumbers(view, 'me')).toMatchObject({ label: '總分', value: 29, unit: '分', climb: [{ value: 8 }, { value: 20 }, { value: 29 }], months: [{ value: 20 }, { value: 9 }] });
    expect(boardNumbers(view, 'group')).toMatchObject({ value: 1231, months: [{ value: 1100 }, { value: 131 }] });
    expect(boardNumbers(view, 'church')).toMatchObject({ label: '答題人數', value: 214, unit: '人', months: [{ value: 208 }, { value: 126 }] });
  });
  it('writes a thousand and more as K, never more than there is', () => {
    expect([0, 999, 1000, 2539, 2999, 12_000, 42_661, 142_661].map(shortNumber)).toEqual(['0', '999', '1K', '2.5K', '2.9K', '12K', '42.6K', '142K']);
  });
  it('每月 starts at the first month with anything, under its own name', () => {
    const only = (month: string): QuizPointsMonth => ({ ...view, today: '2026-12-26', trend: { ...view.trend, mine: [{ date: `${month}-23`, points: 8 }] } });
    expect(boardNumbers(only('2026-12'), 'me').months).toEqual([{ month: '2026-12', value: 8 }]);
    expect(monthBars(boardNumbers(only('2026-12'), 'me').months).bars.map((bar) => bar.name)).toEqual(['12 月']);
    expect(monthBars(boardNumbers(only('2026-10'), 'me').months).bars.map((bar) => `${bar.name} ${bar.label}`)).toEqual(['10 月 8', '11 月 0', '12 月 0']);
    expect(boardNumbers({ ...view, trend: { ...view.trend, mine: [] } }, 'me').months).toHaveLength(1);
  });
  it('draws a line that only climbs and stays inside, with whole numbers beside it', () => {
    const line = climbLine(boardNumbers(view, 'me').climb, view.today)!;
    const ys = line.line.split(' ').map((point) => Number(point.split(',')[1]));
    expect(ys.every((y, index) => index === 0 || y <= ys[index - 1])).toBe(true);
    expect(line.ticks.map((tick) => tick.label)).toEqual(['0', '15', '30']);
    expect(climbLine([], view.today)).toBeNull();
    // 光佑 2026-12-26: three days in December fill the picture, a dot and a date each, instead of a stroke at the right edge.
    const few = climbLine([{ date: '2026-12-23', value: 8 }, { date: '2026-12-24', value: 11 }, { date: '2026-12-25', value: 14 }], '2026-12-26')!;
    expect(few.dots).toHaveLength(3); expect(few.months.map((month) => month.label)).toEqual(['12/23', '12/24', '12/25']);
    expect(few.dots[0].x).toBeLessThan(150); expect(few.line.startsWith('40,')).toBe(true);
    // A year later: month names, no dots, nothing outside.
    const year = climbLine([...Array.from({ length: 20 }, (_, at) => ({ date: `2027-03-${10 + at}`, value: 5 + at })), { date: '2027-12-30', value: 900 }], '2027-12-31')!;
    expect(year.dots).toEqual([]); expect(year.months[0].label).toBe('3/10'); expect(year.months.slice(1).every((month) => month.label.endsWith('/1'))).toBe(true); expect(year.months.length).toBeLessThanOrEqual(5);
    // Three days, then nothing until the 20th: no date over another. And just past a month: the first day is still named.
    const crowded = climbLine(['01', '02', '03'].map((day, at) => ({ date: `2027-01-${day}`, value: 5 + at })), '2027-01-20', 15)!.months;
    crowded.slice(1).forEach((month, at) => expect(month.x - crowded[at].x).toBeGreaterThan(30));
    expect(climbLine([{ date: '2027-01-02', value: 5 }], '2027-02-03')!.months.map((month) => month.label)).toEqual(['1/2']);
    // The first day of all: a line up from nothing.
    expect(climbLine([{ date: '2027-01-01', value: 10 }], '2027-01-01')!.line.split(' ').length).toBeGreaterThanOrEqual(2);
    expect([1, 29, 401, 2539, 7598].map(niceTop)).toEqual([2, 30, 500, 3000, 8000]);
  });
  it('keeps a place for every month, one width, and says each fruit’s size', () => {
    const year = monthBars(Array.from({ length: 12 }, (_, index) => ({ month: `2027-${String(index + 1).padStart(2, '0')}`, value: index * 20 })));
    expect([year.bars.length, new Set(year.bars.map((bar) => bar.width)).size, year.many]).toEqual([12, 1, true]);
    expect(year.bars.every((bar) => bar.left >= 0 && bar.left + bar.width <= 336 && bar.y >= 12)).toBe(true);
    expect(fruitSizes(view.trend.mine)).toEqual([0.86, 1, 0.9]);
    // A better day later never makes an earlier fruit smaller.
    expect(fruitSizes([{ date: 'a', points: 5 }, { date: 'b', points: 40 }])[0]).toBe(fruitSizes([{ date: 'a', points: 5 }])[0]);
    expect([shiftBoardMonth('2027-01', -1), shiftBoardMonth('2027-12', 1)]).toEqual(['2026-12', '2028-01']);
  });
});
