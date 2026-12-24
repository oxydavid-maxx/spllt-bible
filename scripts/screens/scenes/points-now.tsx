import { createRoot } from 'react-dom/client';
import { Text, View } from 'react-native';
// 積分 as every member without 答題 has it; render with --ref f21f4ba.
import { SelectedDayCard } from '@app/src/ui/gamification/SelectedDayCard';
import { DevotionTodayButton } from '@app/src/ui/gamification/DevotionTodayButton';
import { CompletionTodayButton } from '@app/src/ui/CompletionTodayButton';
import { CongregationLineView } from '@app/src/ui/congregation/CongregationLine';
import { GroupReadingCard } from '@app/src/ui/gamification/GroupReadingCard';
import { ReadingCalendarCard } from '@app/src/ui/gamification/ReadingCalendarCard';
import { ScoreHistoryCard } from '@app/src/ui/gamification/ScoreHistoryCard';
import { ScoreProfile } from '@app/src/ui/gamification/ScoreProfile';

const today = '2026-12-24', none = () => undefined;
const dates = Array.from({ length: 85 }, (_, i) => new Date(Date.UTC(2026, 9, 1 + i)).toISOString().slice(0, 10));
const add = (step: (i: number) => number) => { let sum = 0; return dates.map((_, i) => (sum += step(i))); };
const days = new Map(dates.map((date, i) => [date, { planId: 'p', references: ['REV.15', 'REV.16', 'PSA.149'], completed: i % 5 !== 0 && date !== today, canComplete: true }]));
const december = dates.filter((date) => date.startsWith('2026-12'));
const group = { scope: 'youth', month: '2026-12', today, todayReaders: 5, yesterdayReaders: 9, days: december.map((date, i) => ({ date, readers: 4 + (i * 5) % 8 })), monthReads: 168, busiest: { date: '2026-12-13', readers: 11 }, qualifyingDays: 15, myDaysThisMonth: 14,
  prizes: [{ id: 'beanbag', name: '新的懶骨頭 (摩脫教室)', icon: 'beanbag', members: 10, months: 2, achievedMonths: 0, qualifiedThisMonth: 3 }] };
const history = { from: dates[0], today, points: add((i) => (i % 5 === 0 ? 0 : 1)), devotions: add((i) => (i % 3 === 0 ? 1 : 0)), months: [['2026-10', 25, 11], ['2026-11', 24, 10], ['2026-12', 19, 8]].map(([month, points, devotionDays]) => ({ month, points, devotionDays })) };
const target = { rewardId: 'r', name: '飲料兌換券', costPoints: 120, active: true, revision: 1 };
const profile = { memberId: 'me', displayName: '王小明', earnedTotal: 68, band: 2, months: [], permissions: { canEditTarget: true, canRedeem: true }, private: { redeemableBalance: 68, targetReward: target } };
const Head = ({ title }: { title: string }) => <Text style={{ color: '#1A5544', fontSize: 17, fontWeight: '800' }}>{title}</Text>;
createRoot(document.getElementById('root')!).render(<View style={{ padding: 12 }}><ScoreProfile profile={profile as never} rewards={[target] as never} handedOutBy="輔導" showChartViewToggle={false} chart={<ScoreHistoryCard history={history as never} />} lead={<>
  <SelectedDayCard date={today} today={today} day={days.get(today) as never} onBackToToday={none} action={<View style={{ flexDirection: 'row', gap: 8 }}>
    <View style={{ flex: 1 }}><DevotionTodayButton date={today} today={today} completed={false} pending={false} canMark onToggle={none} /></View>
    <View style={{ flex: 1 }}><CompletionTodayButton record={{ memberId: 'me', planId: 'p', taskDate: today, status: 'UNREPORTED', revision: 0, syncStatus: 'CONFIRMED' } as never} pending={false} retryable={false} canComplete today={today} undoable onComplete={none} onUndo={none} /></View></View>} />
  <Head title="團體" />
  <CongregationLineView variant="points" congregation={{ value: 'youth' } as never} />
  <GroupReadingCard view={group as never} own="youth" onView={none} onPreviousMonth={none} />
  <Head title="個人" />
  <ReadingCalendarCard month="2026-12" today={today} selectedDate={today} days={days as never} onSelect={none} onPreviousMonth={none} onOpenReadingPlan={none} onExportReadingCard={none} devotionDates={new Set(dates.filter((_, i) => i % 3 === 0))} />
</>} /></View>);
