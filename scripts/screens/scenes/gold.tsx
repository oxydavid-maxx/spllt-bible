// 謝謝你 2026, all of 2027 (thanks2026): --scene gold --today 2027-01-10 --pages hello-gold,hello-silver,me-gold,me-silver,account-gold,account-silver,petals
import { createRoot } from 'react-dom/client';
import { Text, View } from 'react-native';
import AccountScreen from '@app/app/account';
import LookScreen from '@app/app/look';
import { AccountEntryButton } from '@app/src/ui/AccountEntryButton';
import { PointsBoard } from '@app/src/ui/gamification/PointsBoard';
import { PetalFall } from '@app/src/ui/thanks/PetalFall';
import { ThanksHost } from '@app/src/ui/thanks/ThanksHost';
import { keepPoints, openThanks, welcomed } from '@app/src/ui/thanks/thanks2026';
import { theme } from '@app/src/ui/Theme';
import type { QuizPointsMonth } from '@app/src/domain/quiz';

const [page = 'hello', tier = 'gold'] = location.hash.slice(1).split('-'), points = tier === 'silver' ? 4 : 43, today = '2027-01-10';
const mine = ['01', '02', '04', '05', '06', '07', '08', '09'].map((day, i) => ({ date: `2027-01-${day}`, points: [10, 9, 7, 6, 10, 8, 9, 9][i]! }));
const view: QuizPointsMonth = { month: '2027-01', today, group: '豐盛小組', since: '', points2026: points, days: Object.fromEntries(mine.map((day) => [day.date, { status: 'answered' as const, score: day.points }])),
  myPoints: 68, groupPoints: 420, trend: { mine, group: mine }, church: [], people: { total: 0, trend: [], months: [] }, leaves: { mine: 8, group: 60, places: [0], place: 0 }, forest: { points: [68], mine: 0, kinds: [0] }, reading: { myPoints: 0, groupPoints: 0, days: {}, devotions: 0 } };
const Points = () => <View style={{ height: 844 }}>
  <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 16, paddingRight: 6, backgroundColor: theme.colors.surface }}><Text style={{ fontSize: 21, fontWeight: '800', color: theme.colors.ink }}>積分</Text><AccountEntryButton /></View>
  <PointsBoard client={{ getPoints: async () => view }} today={today} active tier={tier as never} onOpenDay={() => undefined} onExport={() => undefined} /></View>;
const root = document.getElementById('root')!; root.style.width = '390px';
void openThanks('me').then(() => { keepPoints('me', points, today); if (page !== 'hello') welcomed(tier as never);
  createRoot(root).render(page === 'look' ? <View style={{ height: 844 }}><LookScreen /></View> : page === 'account' ? <View style={{ height: 844 }}><AccountScreen /></View> : <View style={{ height: 844 }}><Points />{page === 'hello' ? <ThanksHost client={null} memberId="me" /> : page === 'petals' ? <PetalFall run={1} /> : null}</View>); });
