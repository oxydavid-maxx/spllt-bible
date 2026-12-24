import type { QuizPointsMonth } from '../../domain/quiz';

/** 積分 in one screen (光佑 2026-12-24): what each square, line and bar of PointsBoard.tsx says. */
export type BoardSide = 'quiz' | 'reading';
export interface BoardCell { date: string; day: number; state: 'done' | 'open' | 'idle'; mark: string; canOpen: boolean; label: string }

export function shiftBoardMonth(month: string, by: number): string {
  const [year, value] = month.split('-').map(Number);
  return new Date(Date.UTC(year, value - 1 + by, 1, 12)).toISOString().slice(0, 7);
}
const dayName = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8))}`;

/** Weeks of seven, Sunday first; null is a square outside the month. */
export function boardCells(month: string, today: string, side: BoardSide, view: QuizPointsMonth | undefined): Array<Array<BoardCell | null>> {
  const [year, value] = month.split('-').map(Number);
  const cells: Array<BoardCell | null> = Array.from({ length: new Date(Date.UTC(year, value - 1, 1)).getUTCDay() }, () => null);
  const count = new Date(Date.UTC(year, value, 0)).getUTCDate();
  for (let day = 1; day <= count; day += 1) {
    const date = `${month}-${String(day).padStart(2, '0')}`, name = dayName(date);
    if (side === 'quiz') {
      const quiz = view?.days[date];
      cells.push(quiz?.status === 'answered' ? { date, day, state: 'done', mark: quiz.score === null ? 'check' : String(quiz.score), canOpen: false, label: `${name} 答過了${quiz.score === null ? '，分數還沒讀到' : `，${quiz.score} 分`}` }
        : quiz?.status === 'open' ? { date, day, state: 'open', mark: '', canOpen: true, label: `${name} 還沒答，去答題` }
          : { date, day, state: 'idle', mark: '', canOpen: false, label: `${name} 沒有題目` });
    } else {
      const read = view?.reading.days[date];
      cells.push(read ? { date, day, state: 'done', mark: read.devotion ? 'leaf' : 'check', canOpen: true, label: `${name} 讀完了${read.devotion ? '，也讀了靈修' : ''}` }
        : { date, day, state: date <= today ? 'open' : 'idle', mark: '', canOpen: date <= today, label: date <= today ? `${name} 還沒讀，去讀經` : `${name} 還沒到` });
    }
  }
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, index) => cells.slice(index * 7, index * 7 + 7));
}

export function boardLine(view: QuizPointsMonth, side: BoardSide): string {
  if (side === 'reading') return `這個月讀了 ${Object.keys(view.reading.days).length} 天，靈修 ${view.reading.devotions} 天`;
  if (!view.group) return '到「我的帳戶」選小組，就會算進你的答題積分';
  const answered = Object.entries(view.days).filter(([, day]) => day.status === 'answered').sort(([left], [right]) => right.localeCompare(left));
  const last = answered.find(([, day]) => day.score !== null);
  return `這個月答了 ${answered.length} 天${last ? `，${last[0] === view.today ? '今天' : dayName(last[0])} 得 ${last[1].score} 分` : ''}`;
}

/** The church's number: the last day before today, because today is still going; today's when it is the only one. */
export function latestFullDay(view: QuizPointsMonth): { people: number; label: string } | null {
  const before = view.church.filter((day) => day.date < view.today).at(-1), day = before ?? view.church.at(-1);
  if (!day) return null;
  const yesterday = new Date(Date.parse(`${view.today}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  return { people: day.people, label: day.date === view.today ? '今天' : day.date === yesterday ? '昨天' : dayName(day.date) };
}
export function churchBars(view: QuizPointsMonth): Array<{ date: string; share: number }> {
  const days = view.church.slice(-7), most = Math.max(1, ...days.map((day) => day.people));
  return days.map((day) => ({ date: day.date, share: day.people / most }));
}
