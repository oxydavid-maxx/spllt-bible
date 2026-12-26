import type { DayPeople, DayPoints, QuizPointsMonth } from '../../domain/quiz';

/**
 * 積分 (光佑 2026-12-24, 第十七版): what each number, line, bar and square of PointsBoard.tsx says. 「我」 and my small
 * group are the form's points; the church is people, and somebody who answers on two days is still one person.
 */
export type BoardWho = 'me' | 'group' | 'church';
export interface BoardCell { date: string; day: number; state: 'done' | 'open' | 'idle'; mark: string; canOpen: boolean; label: string }

export function shiftBoardMonth(month: string, by: number): string {
  const [year, value] = month.split('-').map(Number);
  return new Date(Date.UTC(year, value - 1 + by, 1, 12)).toISOString().slice(0, 7);
}
const dayName = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8))}`;
/** 2539 → 「2.5K」, 12000 → 「12K」; below a thousand as it is. */
export function shortNumber(value: number): string {
  if (value < 1000) return String(value);
  const thousands = Math.floor(value / 100) / 10;
  return `${thousands >= 100 ? Math.floor(thousands) : thousands}K`;
}

/** Weeks of seven, Sunday first; null is a square outside the month. A Sunday whose form is open is a day like any other. */
export function boardCells(month: string, today: string, who: BoardWho, view: QuizPointsMonth | undefined): Array<Array<BoardCell | null>> {
  const [year, value] = month.split('-').map(Number);
  const cells: Array<BoardCell | null> = Array.from({ length: new Date(Date.UTC(year, value - 1, 1)).getUTCDay() }, () => null);
  const count = new Date(Date.UTC(year, value, 0)).getUTCDate();
  const sums = who === 'group' ? new Map(view?.trend.group.map((day) => [day.date, day.points])) : who === 'church' ? new Map(view?.church.map((day) => [day.date, day.people])) : null;
  for (let day = 1; day <= count; day += 1) {
    const date = `${month}-${String(day).padStart(2, '0')}`, name = dayName(date);
    if (sums) {
      const total = sums.get(date);
      cells.push({ date, day, state: total === undefined ? 'idle' : 'done', mark: total === undefined ? '' : shortNumber(total), canOpen: false,
        label: total === undefined ? `${name} 沒有題目` : who === 'church' ? `${name} ${total} 人答題` : `${name} 一共 ${total} 分` });
      continue;
    }
    const quiz = view?.days[date];
    cells.push(quiz?.status === 'answered' ? { date, day, state: 'done', mark: quiz.score === null ? 'check' : String(quiz.score), canOpen: true, label: `${name} 答過了${quiz.score === null ? '，分數還沒讀到' : `，${quiz.score} 分`}` }
      : quiz?.status === 'open' && date < (view?.since ?? '') ? { date, day, state: 'idle', mark: '', canOpen: true, label: `${name} 加入以前，想補可以點` }
      : quiz?.status === 'open' ? { date, day, state: 'open', mark: '', canOpen: true, label: `${name} 還沒答，去那一天` }
        : { date, day, state: 'idle', mark: '', canOpen: false, label: view ? `${name} 沒有題目` : `${name} 還在讀取` });
  }
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, index) => cells.slice(index * 7, index * 7 + 7));
}

export interface BoardNumbers {
  label: string; value: number; unit: '分' | '人';
  /** 累積, one for each day something was added since 1 January. */
  climb: Array<{ date: string; value: number }>;
  /** 每月, from the first month with anything to this one (光佑 2026-12-26, as 累積); an empty month after that is a zero. */
  months: Array<{ month: string; value: number }>;
}
function climb(days: readonly DayPoints[]): BoardNumbers['climb'] { let total = 0; return days.map((day) => ({ date: day.date, value: total += day.points })); }
export function boardNumbers(view: QuizPointsMonth, who: BoardWho): BoardNumbers {
  const year = view.today.slice(0, 4), last = Number(view.today.slice(5, 7));
  const byMonth = (of: (month: string) => number) => {
    const all = Array.from({ length: last }, (_, index) => { const month = `${year}-${String(index + 1).padStart(2, '0')}`; return { month, value: of(month) }; });
    const started = all.findIndex((item) => item.value > 0);
    return all.slice(started < 0 ? -1 : started);
  };
  if (who === 'church') {
    const months = new Map(view.people.months.map((item) => [item.month, item.people]));
    return { label: '答題人數', value: view.people.total, unit: '人', climb: view.people.trend.map((day: DayPeople) => ({ date: day.date, value: day.people })), months: byMonth((month) => months.get(month) ?? 0) };
  }
  const days = who === 'me' ? view.trend.mine : view.trend.group;
  return { label: '總分', value: who === 'me' ? view.myPoints : view.groupPoints ?? 0, unit: '分', climb: climb(days),
    months: byMonth((month) => days.filter((day) => day.date.startsWith(month)).reduce((sum, day) => sum + day.points, 0)) };
}

/** A round top a little above the largest value, whose half is a whole number too. */
export function niceTop(largest: number): number {
  const step = 10 ** Math.floor(Math.log10(Math.max(largest, 1)));
  for (const by of [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10]) { const top = Math.round(by * step); if (top >= largest && top % 2 === 0) return top; }
  return Math.max(2, Math.ceil(largest / 2) * 2);
}
export const CHART = { width: 336, height: 126, left: 40, right: 8, top: 8, bottom: 27 };
const dayNumber = (date: string) => Date.parse(`${date}T12:00:00Z`) / 86_400_000;
/** The line from nothing, the day before the first one, to today, flat on the days nothing was added; null before there is anything to
 * draw. Not from 1 January: three days pressed against the right edge look like nothing (光佑 2026-12-26「很沒有成就感」). */
export function climbLine(points: BoardNumbers['climb'], today: string, labelSize = 12) {
  if (points.length === 0) return null;
  const first = dayNumber(points[0].date) - 1, span = Math.max(1, dayNumber(today) - first), short = span <= 31;
  const top = niceTop(points.at(-1)!.value), { width, height, left, right } = CHART;
  const x = (date: string) => Math.round((left + (dayNumber(date) - first) / span * (width - left - right)) * 10) / 10;
  const y = (value: number) => Math.round((height - CHART.bottom - value / top * (height - CHART.top - CHART.bottom)) * 10) / 10;
  const base = y(0), path = [`${left},${base}`, ...points.map((point) => `${x(point.date)},${y(point.value)}`), `${x(today)},${y(points.at(-1)!.value)}`];
  const months = Array.from({ length: Number(today.slice(5, 7)) }, (_, index) => `${today.slice(0, 4)}-${String(index + 1).padStart(2, '0')}-01`);
  // A dot for each day up to two weeks of them (more look like beads), a date for each within a month; then the first day and the months after it. At most four or so, none over
  // another and none under 「今天」.
  const candidates = short ? points.map((point) => point.date) : [points[0].date, ...months.filter((date) => date > points[0].date)], every = Math.ceil(candidates.length / 4);
  const labels: Array<{ x: number; label: string }> = [];
  let free = 0; const last = width - right - labelSize * 2 - 8;
  candidates.forEach((date, index) => {
    const at = x(date), label = `${Number(date.slice(5, 7))}/${Number(date.slice(8))}`, wide = label.length * labelSize * 0.58, from = at < 60 ? at : at - wide / 2;
    if (index % every !== 0 || from < free || from + wide > last) return;
    labels.push({ x: at, label }); free = from + wide + 8;
  });
  return { line: path.join(' '), area: `${path.join(' ')} ${x(today)},${base}`, dots: points.length <= 14 ? points.map((point) => ({ x: x(point.date), y: y(point.value) })) : [], end: { x: x(today), y: y(points.at(-1)!.value) },
    ticks: [0, top / 2, top].map((value) => ({ y: y(value), label: shortNumber(value) })), months: labels };
}
export function monthBars(months: BoardNumbers['months']) {
  const { width, height } = CHART, many = months.length > 4, slot = (width - 8) / Math.max(months.length, 1), bar = many ? slot * 0.62 : Math.min(84, slot * 0.7);
  const largest = Math.max(1, ...months.map((item) => item.value)), base = height - CHART.bottom;
  return { base, many, bars: months.map((item, index) => { const x = 4 + slot * (index + 0.5), tall = item.value / largest * (height - 46); return { month: item.month, x: Math.round(x * 10) / 10, left: Math.round((x - bar / 2) * 10) / 10, width: Math.round(bar * 10) / 10, y: Math.round((base - tall) * 10) / 10, height: Math.round(tall * 10) / 10, label: shortNumber(item.value), name: many ? String(Number(item.month.slice(5))) : `${Number(item.month.slice(5))} 月` }; }) };
}
/**
 * The size of each answered day's fruit, 0 to 1, from that day's score alone (`half` is the score of a half-grown one), so
 * a better day later never makes an earlier fruit smaller.
 */
export function fruitSizes(days: readonly DayPoints[], half = 6): number[] {
  return days.map((day) => Math.round(Math.min(1, Math.max(0, day.points) / (Math.max(0, day.points) + half) * 1.5) * 100) / 100);
}
