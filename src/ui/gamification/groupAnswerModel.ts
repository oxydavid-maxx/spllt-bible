import type { GroupAnsweringView } from '../../domain/quiz';
import type { Congregation } from '../../services/devotionClient';
import { GROUP_NAME } from '../congregation/congregationCopy';
import { monthName } from './groupReadingModel';
import { niceTop } from './scoreHistoryModel';

/**
 * 一起答題 on the 積分 page (光佑 2026-12-13): how many answered each day, in my small group, 青年 or the whole
 * church. Numbers of people and nothing else. The words and the line's geometry live here so they can be checked.
 */
export type AnswerSide = GroupAnsweringView['scope'];

export const ANSWER_SIDE_NAME: Record<AnswerSide, string> = { group: '小組', youth: GROUP_NAME.youth, main: GROUP_NAME.main };

/**
 * The switch, left to right. 主堂 has no 青年 to look at (全教會 is their side); without a small group there is no
 * 小組. One side left means no switch at all.
 */
export function answerSides(own: Congregation | null, _hasGroup?: boolean): AnswerSide[] {
  // 小組那一格拿掉 (光佑 2026-12-14): a small group is too few people; a day's count would name who did not answer.
  return [...(own === 'main' ? [] : ['youth' as const]), 'main'];
}

export function answerTitle(view: Pick<GroupAnsweringView, 'scope' | 'groupName'>): string {
  return `${view.scope === 'group' ? view.groupName ?? ANSWER_SIDE_NAME.group : ANSWER_SIDE_NAME[view.scope]}一起答題`;
}

const isSunday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay() === 0;
export const HIDDEN_COUNT = '人數先不顯示';
export const SUNDAY_COUNT = '週日沒有題目';

/** A tile's value. A number under the privacy floor comes as null and is never explained as 「不到 N 人」. */
export function tileValue(date: string, readers: number | null): { number: string | null; text: string } {
  if (isSunday(date)) return { number: null, text: SUNDAY_COUNT };
  return readers === null ? { number: null, text: HIDDEN_COUNT } : { number: String(readers), text: ' 人答了' };
}

/** 「12 月到今天一起答了 211 人次」: the one running number, the shown days added up. Past months drop 「到今天」. */
export function answersLine(view: Pick<GroupAnsweringView, 'month' | 'today' | 'monthReads'>): { lead: string; reads: string; tail: string } {
  return { lead: `${monthName(view.month)}${view.month === view.today.slice(0, 7) ? '到今天' : ''}一起答了 `, reads: String(view.monthReads), tail: ' 人次' };
}

export const TREND_BOX = { width: 330, height: 132, left: 26, right: 322, top: 16, bottom: 104 } as const;

export interface TrendDot { date: string; x: number; y: number; readers: number; today: boolean; }
export interface AnswerTrend {
  top: number;
  /** One polyline per unbroken run of shown days: the line stops at a day whose number is not shown. */
  lines: string[];
  dots: TrendDot[];
  firstLabel: string;
  lastLabel: string;
}

const shortDate = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;
const round = (value: number) => Math.round(value * 10) / 10;

/**
 * 「每天答題的人數」: x is every Monday to Saturday of the month (Sundays are not on the axis, so Saturday joins
 * Monday), y the number of people. A day without a shown number has no dot and breaks the line.
 */
export function answerTrend(view: Pick<GroupAnsweringView, 'month' | 'today' | 'days'>): AnswerTrend {
  const [year, month] = view.month.split('-').map(Number);
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const axis = Array.from({ length }, (_, index) => `${view.month}-${String(index + 1).padStart(2, '0')}`).filter((date) => !isSunday(date));
  const shown = new Map(view.days.map((day) => [day.date, day.readers]));
  const top = niceTop(Math.max(0, ...view.days.map((day) => day.readers ?? 0)));
  const x = (index: number) => axis.length === 1 ? (TREND_BOX.left + TREND_BOX.right) / 2 : TREND_BOX.left + index * (TREND_BOX.right - TREND_BOX.left) / (axis.length - 1);
  const y = (value: number) => TREND_BOX.bottom - value / top * (TREND_BOX.bottom - TREND_BOX.top);
  const dots: TrendDot[] = [];
  const runs: TrendDot[][] = [[]];
  axis.forEach((date, index) => {
    const readers = shown.get(date) ?? null;
    if (readers === null) { if (runs[runs.length - 1].length > 0) runs.push([]); return; }
    const dot = { date, x: round(x(index)), y: round(y(readers)), readers, today: date === view.today };
    dots.push(dot); runs[runs.length - 1].push(dot);
  });
  return {
    top, dots,
    lines: runs.filter((run) => run.length > 1).map((run) => run.map((dot) => `${dot.x},${dot.y}`).join(' ')),
    firstLabel: shortDate(axis[0]), lastLabel: shortDate(axis[axis.length - 1]),
  };
}

/** 「12/9 · 18 人」: the number read off a tapped dot. */
export const dotReadout = (dot: Pick<TrendDot, 'date' | 'readers'>) => `${shortDate(dot.date)} · ${dot.readers} 人`;

/** The dot nearest a tap, by x (in the chart's own units). */
export function nearestDot(dots: readonly TrendDot[], x: number): TrendDot | null {
  return dots.reduce<TrendDot | null>((best, dot) => !best || Math.abs(dot.x - x) < Math.abs(best.x - x) ? dot : best, null);
}
