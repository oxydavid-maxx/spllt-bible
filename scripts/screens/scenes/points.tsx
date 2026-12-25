// 積分 as drawn by the app: --scene points; pages side by side.
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { View } from 'react-native';
import { PointsBoard } from '@app/src/ui/gamification/PointsBoard';
import { FriendScore } from '@app/src/ui/gamification/FriendScore';
import type { QuizPointsMonth } from '@app/src/domain/quiz';

const today = '2027-02-17';
const dates: string[] = [];
for (let day = new Date('2027-01-01T12:00:00Z'); day.toISOString().slice(0, 10) <= today; day = new Date(day.getTime() + 86_400_000)) if (day.getUTCDay() !== 0) dates.push(day.toISOString().slice(0, 10));
let seed = 7; const next = (from: number, to: number) => { seed = (seed * 16807) % 2147483647; return from + seed % (to - from + 1); };
const mine = dates.slice(0, -1).filter((_, i) => i !== 34).map((date) => ({ date, points: next(7, 12) })), group = dates.map((date) => ({ date, points: next(45, 78) }));
const church = dates.map((date) => ({ date, people: next(96, 129) }));
const view = (month: string): QuizPointsMonth => ({
  month, today, group: '豐盛小組', since: '', points2026: 68,
  days: Object.fromEntries(dates.filter((date) => date.startsWith(month)).map((date) => { const own = mine.find((day) => day.date === date); return [date, own ? { status: 'answered', score: own.points } : { status: 'open', score: null }]; })),
  myPoints: mine.reduce((sum, day) => sum + day.points, 0), groupPoints: group.reduce((sum, day) => sum + day.points, 0), trend: { mine, group }, church: church.filter((day) => day.date.startsWith(month)),
  people: { total: 214, trend: dates.map((date, i) => ({ date, people: Math.min(214, Math.round(126 + 88 * (1 - Math.exp(-i / 9)))) })), months: [{ month: '2027-01', people: 208 }, { month: '2027-02', people: 205 }] },
  leaves: { mine: 38, group: 165, places: Array.from({ length: 12 }, (_, i) => i), place: 0 }, forest: { points: [900, 2100, 400, 1500, 3100, 700, 1200, 250, 1800, 950, 2539, 300, 150, 600, 420, 1300, 800, 2200, 500, 1000, 1600, 350, 720, 980, 1450, 260, 7598], mine: 10, kinds: [] },
  reading: { myPoints: 0, groupPoints: 0, days: {}, devotions: 0 },
});
const client = { getPoints: async (month: string) => view(month) };
const root = document.getElementById('root')!; root.style.width = '1600px'; root.style.flexDirection = 'row';
createRoot(root).render(<View style={{ flexDirection: 'row', gap: 10 }}>
  {['me', 'me-month', 'group', 'church'].map((name) => <View key={name} nativeID={name} style={{ width: 390, height: 1260 }}><PointsBoard client={client} today={today} active onOpenDay={() => undefined} onExport={() => undefined} /></View>)}
</View>);
const press = (page: string, label: string) => (document.querySelector(`#${page} [aria-label="${label}"]`) as HTMLElement | null)?.click();
setTimeout(() => { press('me-month', '每月'); press('group', '豐盛小組'); press('church', '全教會'); }, 600);
void act; void FriendScore;
