import { createRoot } from 'react-dom/client';
import { View } from 'react-native';
// 積分 before 2026-12-24 for a member with 答題; render with --ref f21f4ba.
import { GroupAnswerCard } from '@app/src/ui/gamification/GroupAnswerCard';
import { ReadingCalendarCard } from '@app/src/ui/gamification/ReadingCalendarCard';
import { ScoreHistoryCard } from '@app/src/ui/gamification/ScoreHistoryCard';

const dates = Array.from({ length: 85 }, (_, i) => new Date(Date.UTC(2026, 9, 1 + i)).toISOString().slice(0, 10));
const add = (step: (date: string, i: number) => number) => { let sum = 0; return dates.map((date, i) => (sum += step(date, i))); };
const sunday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay() === 0;
const months = ['2026-10', '2026-11', '2026-12'];
const history = { from: dates[0], today: '2026-12-24', points: add((d, i) => (sunday(d) || i % 5 === 0 ? 0 : 1)), devotions: add((_d, i) => (i % 3 === 0 ? 1 : 0)), months: months.map((month, i) => ({ month, points: [20, 21, 17][i], devotionDays: [9, 10, 7][i] })),
  quiz: { points: add((d, i) => (sunday(d) || i % 6 === 0 ? 0 : 8)), months: months.map((month, i) => ({ month, points: [168, 176, 140][i], answeredDays: [21, 22, 17][i], formDays: [27, 25, 20][i] })),  } };
const view = { scope: 'main', groupName: '應許', month: '2026-12', today: '2026-12-24', todayReaders: 64, yesterdayReaders: 118, monthReads: 2140, days: dates.filter((d) => d.startsWith('2026-12')).map((date, i) => ({ date, readers: sunday(date) ? null : 98 + (i * 7) % 29 })) };
const days = new Map(dates.map((date, i) => [date, { planId: 'p', references: [], completed: i % 5 !== 0, canComplete: true }]));
const none = () => undefined;
createRoot(document.getElementById('root')!).render(<View style={{ padding: 12, gap: 12 }}>
  <GroupAnswerCard view={view as never} sides={['youth', 'main'] as never} onView={none} onPreviousMonth={none} />
  <ReadingCalendarCard month="2026-12" today="2026-12-24" selectedDate="2026-12-24" days={days as never} onSelect={none} onPreviousMonth={none} onOpenReadingPlan={none} onExportReadingCard={none} devotionDates={new Set(dates.filter((_, i) => i % 3 === 0))} />
  <ScoreHistoryCard history={history as never} />
</View>);
