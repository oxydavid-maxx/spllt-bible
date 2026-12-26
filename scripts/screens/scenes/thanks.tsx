// 「謝謝你 2026 一起讀經」 in 積分 as drawn by the app: --scene thanks --today 2027-01-10 --pages fresh,film,none,big
import { createRoot } from 'react-dom/client';
import { View } from 'react-native';
import { PointsBoard } from '@app/src/ui/gamification/PointsBoard';
import { ThanksCard } from '@app/src/ui/gamification/ThanksCard';
import type { QuizPointsMonth } from '@app/src/domain/quiz';

const today = '2027-01-10', film = { rewardId: 'film', name: '一起看電影', costPoints: 1, active: true, revision: 1 }, small = { ...film, rewardId: 'small', name: '精美小禮物' };
const mine = ['01', '02', '04', '05', '06', '07', '08', '09'].map((day, i) => ({ date: `2027-01-${day}`, points: [10, 9, 7, 6, 10, 8, 9, 9][i]! }));
const view = (points2026: number): QuizPointsMonth => ({ month: '2027-01', today, group: '豐盛小組', since: '', points2026, days: Object.fromEntries(mine.map((day) => [day.date, { status: 'answered' as const, score: day.points }])),
  myPoints: 68, groupPoints: 420, trend: { mine, group: mine }, church: [], people: { total: 0, trend: [], months: [] }, leaves: { mine: 8, group: 60, places: [0], place: 0 }, forest: { points: [68], mine: 0, kinds: [0] }, reading: { myPoints: 0, groupPoints: 0, days: {}, devotions: 0 } });
const gifts = (picked: typeof film | null) => ({ memberId: 'me', client: { getRewards: async () => [film, small], getProfile: async () => ({ private: { redeemableBalance: 43, targetReward: picked } }), setRewardTarget: async () => undefined } as never });
const page = location.hash.slice(1) || 'fresh', points = page === 'none' ? 0 : 43;
const root = document.getElementById('root')!; root.style.width = page === 'narrow' ? '320px' : '390px';
createRoot(root).render(page === 'narrow'
  ? <View style={{ padding: 12, backgroundColor: '#f2f4f4' }}><ThanksCard client={gifts(small).client} memberId="me" today={today} points={points} active /></View>
  : <View style={{ height: 844 }}><PointsBoard client={{ getPoints: async () => view(points) }} today={today} active gifts={gifts(page === 'film' ? film : null)} onOpenDay={() => undefined} onExport={() => undefined} /></View>);
