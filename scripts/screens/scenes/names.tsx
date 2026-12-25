// Every page of the approved design (第十七版), drawn by the app's own components under the same name (b2, e3, f4 …), to be
// laid beside the approved picture: --scene approved --today 2027-02-17 --pages b2,e3 --out shots. Made-up people only.
import { useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import AccountScreen from '@app/app/account';
import ProfileScreen from '@app/app/profile';
import type { QuizPointsMonth } from '@app/src/domain/quiz';
import { CatchUpBar } from '@app/src/ui/CatchUpBar';
import { ChoiceSheet, type Choice } from '@app/src/ui/ChoiceSheet';
import { CompletionAwardFeedback } from '@app/src/ui/CompletionAwardFeedback';
import { FullscreenReaderLayout, useReaderChrome } from '@app/src/ui/FullscreenReaderLayout';
import { ReadingPlanSheet } from '@app/src/ui/ReadingPlanSheet';
import { SignInScreen } from '@app/src/ui/SignInScreen';
import { theme } from '@app/src/ui/Theme';
import { FriendScore } from '@app/src/ui/gamification/FriendScore';
import { AddFriendPage, FriendsPage, ScanPage } from '@app/src/ui/gamification/FriendPages';
import { PointsBoard } from '@app/src/ui/gamification/PointsBoard';
import { askInvite, InviteSheet, OwnBranch } from '@app/src/ui/quiz/InviteSheet';
import { JoinGate } from '@app/src/ui/quiz/JoinGate';
import { QuizGroupAsk } from '@app/src/ui/quiz/QuizGroupAsk';
import { QuizFormSheet } from '@app/src/ui/quiz/QuizFormSheet';
import { AnnouncementBoard } from '@app/src/ui/AnnouncementBoard';
import { SUNDAY_SLOTS } from '@app/src/ui/announcementModel';
import { PLACES, PlacePin } from '@app/src/ui/PlacePin';
import { Segments } from '@app/src/ui/Segments';
import { ReadAnswerIcon } from '@app/src/ui/quiz/ReadAnswerIcon';

const page = location.hash.slice(1), today = '2027-02-17', SUNDAY = '2027-02-21', nothing = () => undefined;
if (page === 'c8' || page === 'c9') { const Then = Date, now = Then.parse(`${SUNDAY}T04:00:00Z`); window.Date = class extends Then { constructor(...at: []) { if (at.length) super(...at); else super(now); } static now() { return now; } } as DateConstructor; }
const frame = { width: 390, height: 844, overflow: 'hidden' as const, backgroundColor: theme.colors.surface };
const Tabs = ({ on }: { on: 0 | 1 | 2 }) => <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 49, flexDirection: 'row', backgroundColor: theme.colors.surface, borderTopWidth: 1, borderTopColor: theme.colors.border }}>
  {(['公告', '讀經答題', '積分'] as const).map((name, i) => { const color = i === on ? theme.colors.primaryText : theme.colors.muted; return <View key={name} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>{i === 1 ? <ReadAnswerIcon color={color} size={24} /> : <MaterialCommunityIcons name={i ? 'chart-line' : 'bullhorn-outline'} size={24} color={color} />}<Text style={{ fontSize: 12, fontWeight: '700', color }}>{name}</Text></View>; })}</View>;
// The tab's own header and bar are drawn by the navigator; these stand in for them.
const Head = ({ title = '積分' }: { title?: string }) => <View style={{ height: 52, borderBottomWidth: 1, borderBottomColor: theme.colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, backgroundColor: theme.colors.surface }}><Text style={{ fontSize: 20, fontWeight: '800', color: theme.colors.ink }}>{title}</Text><View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>{title === '積分' ? <MaterialCommunityIcons name="account-multiple-outline" size={27} color={theme.colors.primaryText} /> : null}<Text style={{ width: 34, lineHeight: 34, borderRadius: 17, overflow: 'hidden', textAlign: 'center', color: '#fff', fontWeight: '700', backgroundColor: theme.colors.primaryFill }}>王</Text></View></View>;

const VERSES = ['耶和華啊，我要求告你！', '我的磐石啊，不要向我緘默！', '倘若你向我閉口，', '我就如將死的人一樣。', '我呼求你，向你至聖所舉手的時候，', '求你垂聽我懇求的聲音！'];
const Scripture = ({ top = 99 }: { top?: number }) => <View style={{ paddingTop: top, paddingHorizontal: 16 }}><Text style={{ fontSize: STARTED_SIZE.scripture * 1.25, fontWeight: '700', color: theme.colors.ink }}>求主幫助</Text>{[...VERSES, ...VERSES, ...VERSES].map((line, i) => <Text key={i} style={{ fontSize: STARTED_SIZE.scripture * 1.125, lineHeight: STARTED_SIZE.scripture * 2, color: theme.colors.ink }}>{line}</Text>)}</View>;
type Quiz = { status: 'none' | 'open' | 'answered'; score: number | null };
function Reader({ alone = false, quiz, sheet, done = false, end = false, date = today, notice, feedback, rest, refs = ['PSA.28', 'PSA.29', 'PSA.30'] }: { alone?: boolean; quiz: Quiz | null; /** The ⋯ sheet: open, or on its 外觀 page. */ sheet?: 'more' | 'look'; done?: boolean; end?: boolean; date?: string; notice?: ReactNode; feedback?: ReactNode; rest?: { title: string; body: string }; refs?: string[] }) {
  const chrome = useReaderChrome();
  useEffect(() => { if (!sheet) return; chrome.openMore(); if (sheet === 'look') setTimeout(() => document.querySelector<HTMLElement>('[aria-label^="外觀"]')?.click(), 300); }, []);
  const near = (days: number) => new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
  useEffect(() => { if (end) { const timer = setTimeout(() => chrome.handleCanvasEdge({ atEnd: true }), 300); return () => clearTimeout(timer); } }, []);
  return <View style={frame}><FullscreenReaderLayout reader={<Scripture top={notice ? 139 : 99} />} controls={{ ready: true, openVersionPicker: nothing, openSettings: nothing, openChapterPicker: nothing } as never} chrome={chrome} chapterUsfm={end || done && date === today ? refs[refs.length - 1] : refs[0] ?? 'JHN.1'} versionId={46} references={refs} selectionSource={rest ? 'FREE' : 'ASSIGNED'} activeReferenceIndex={end || done && date === today ? refs.length - 1 : 0} onSelectReference={nothing} restDay={rest}
    selectedDate={date} previousDate={near(-1)} nextDate={near(1)} onSelectDate={nothing} onOpenReadingPlan={nothing} completed={done} onComplete={nothing} onUndo={nothing} metadata={null} topNotice={notice} completionFeedback={feedback} readReferences={refs.map((_, i) => done || (end && i < refs.length - 1))} quiz={quiz && { ...quiz, onPress: nothing }} />{alone ? null : <Tabs on={1} />}</View>;
}
const over = (under: ReactNode, choice: Choice) => <View style={frame}>{under}<ChoiceSheet choice={choice} onClose={nothing} /></View>;

const dates: string[] = [];
for (let at = Date.parse('2027-01-01T12:00:00Z'); at <= Date.parse(`${today}T12:00:00Z`); at += 86_400_000) if (new Date(at).getUTCDay() !== 0) dates.push(new Date(at).toISOString().slice(0, 10));
let seed = 7; const next = (from: number, to: number) => { seed = (seed * 16807) % 2147483647; return from + seed % (to - from + 1); };
const mine = dates.slice(0, -1).filter((_, i) => i !== 34).map((date) => ({ date, points: next(7, 12) })), group = dates.map((date) => ({ date, points: next(45, 78) }));
const total = (items: Array<{ points: number }>) => items.reduce((sum, item) => sum + item.points, 0);
const points = (month: string): QuizPointsMonth => ({
  month, today, group: '豐盛小組', since: page === 'd12' ? today : '', points2026: 68,
  days: Object.fromEntries(dates.filter((date) => date.startsWith(month)).map((date) => { const own = page === 'd12' ? undefined : mine.find((day) => day.date === date); return [date, own ? { status: 'answered', score: own.points } : { status: 'open', score: null }]; })),
  myPoints: page === 'd12' ? 0 : total(mine), groupPoints: total(group), trend: { mine: page === 'd12' ? [] : mine, group }, church: dates.filter((date) => date.startsWith(month)).map((date) => ({ date, people: next(96, 129) })),
  people: { total: 214, trend: dates.map((date, i) => ({ date, people: Math.min(214, Math.round(126 + 88 * (1 - Math.exp(-i / 9)))) })), months: [{ month: '2027-01', people: 208 }, { month: '2027-02', people: 205 }] },
  leaves: { mine: 38, group: 165, places: Array.from({ length: 12 }, (_, i) => i), place: 0 }, forest: { points: [900, 2100, 400, 1500, 3100, 700, 1200, 250, 1800, 950, 2539, 300, 150, 600, 420, 1300, 800, 2200, 500, 1000, 1600, 350, 720, 980, 1450, 260, 7598], mine: 10, kinds: [] },
  reading: { myPoints: 0, groupPoints: 0, days: {}, devotions: 0 },
});
const client = { getPoints: async (month: string) => points(month) };
function Down({ children }: { children: ReactNode }) { useEffect(() => { const timer = setTimeout(scrollDown, 900); return () => clearTimeout(timer); }, []); return <View style={{ ...frame, backgroundColor: theme.colors.background }}><View style={{ height: 538 }}>{children}</View></View>; }
const scrollDown = () => { for (const node of Array.from(document.querySelectorAll('div'))) if (node.scrollHeight > node.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(node).overflowY)) node.scrollTop = 9_999; };
function Points({ press = [], down = false }: { press?: string[]; down?: boolean }) {
  useEffect(() => { const timer = setTimeout(() => { press.forEach((label) => (document.querySelector(`[aria-label="${label}"]`) as HTMLElement | null)?.click()); }, 400);
    const later = setTimeout(() => { if (down) for (const node of Array.from(document.querySelectorAll('div'))) if (node.scrollHeight > node.clientHeight + 40 && getComputedStyle(node).overflowY !== 'visible' && getComputedStyle(node).overflowY !== 'hidden') node.scrollTop = 9_999; }, 900);
    return () => { clearTimeout(timer); clearTimeout(later); }; }, []);
  return <View style={frame}><Head /><View style={{ flex: 1, marginBottom: 49 }}><PointsBoard client={client} today={today} active onOpenDay={nothing} onExport={nothing} /></View><Tabs on={2} /></View>;
}
const people = [['a', '陳家安', 402], ['b', '林以諾', 377], ['c', '張恩慈', 298]].map(([memberId, displayName, earnedTotal]) => ({ memberId, displayName, earnedTotal, rank: null })) as never[];
const scores = { a: 402, b: 377, c: 298 };
const friend = { memberId: 'b', points: 377, trend: mine };
const Friends = ({ who = null, added = null }: { who?: string | null; added?: string | null }) => <View style={frame}><FriendsPage people={people} scores={scores} added={added} selected={who} onBack={nothing} onAdd={nothing} onSelect={nothing} onRemove={nothing} error={null}><FriendScore friend={friend} today={today} failed={false} onRetry={nothing} /></FriendsPage><Tabs on={2} /></View>;
const quizDays = Object.fromEntries(dates.map((date) => { const own = mine.find((day) => day.date === date); return [date, own ? { status: 'answered' as const, score: own.points } : { status: 'open' as const, score: null }]; }));
function Invite() { useEffect(() => { askInvite(); }, []); return <InviteSheet />; }
function Wheel() { useEffect(() => { const timer = setTimeout(() => (document.querySelector('[aria-label^="每日讀經時間："]') as HTMLElement | null)?.click(), 400); return () => clearTimeout(timer); }, []); return <View style={frame}><AccountScreen /></View>; }
const Toast = () => { const [event, show] = useState<object | null>(null); useEffect(() => { const timer = setTimeout(() => show({ operationId: 'x', taskDate: '2027-02-04', pointsDelta: 0 }), 1_800); return () => clearTimeout(timer); }, []); return <CompletionAwardFeedback event={event as never} leaf bottomOffset={130} onFinished={nothing} />; };
const Form = ({ answered = false }: { answered?: boolean }) => <QuizFormSheet quiz={{ form: { client: {} as never, date: today, url: 'x', browserUrl: 'x', who: '王小明・豐盛小組', answered }, closeForm: nothing, openInBrowser: nothing, keepScore: nothing, keepDraft: nothing }} />;
const NEWS = { week: '2027-02-14', next: { date: '2/21', topic: '', owner: null, signup: null, sessions: [{ label: '第一堂', kind: '全體去大堂', title: '大堂參加受洗典禮', owner: null }, { label: '第二堂', kind: null, title: '吃喝玩樂躺平系列：出遊或桌遊', owner: null }], slots: SUNDAY_SLOTS.map((slot) => slot.note ? { ...slot, note: '有老師輔導' } : slot) }, standing: null, sermon: { title: '聖誕節交換 party', speaker: '聖誕主日：第一堂參加成人崇拜', slides: 'https://docs.google.com/x' }, past: [] };
const NO = { status: 'none', score: null } as const, OPEN = { status: 'open', score: null } as const, EIGHT = { status: 'answered', score: 8 } as const;
import { STARTED_SIZE } from '@app/src/ui/textSize';
import { OwnNameGate } from '@app/src/ui/quiz/NameSetting';
import { OldNames } from '@app/src/ui/admin/OldNames';
import { ShareSheet } from '@app/src/ui/ShareApp';
function Press({ steps, children }: { steps: string[]; children: ReactNode }) { useEffect(() => { const timers = steps.map((step, i) => setTimeout(() => { if (step.startsWith('=')) { const input = Array.from(document.querySelectorAll('input')).pop() as HTMLInputElement; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, step.slice(1)); input.dispatchEvent(new Event('input', { bubbles: true })); return; } const all = Array.from(document.querySelectorAll('[aria-label]')) as HTMLElement[]; const hit = all.filter((x) => (x.getAttribute('aria-label') ?? '').startsWith(step)).pop() ?? (Array.from(document.querySelectorAll('[role=button],[role=menuitem],[role=radio]')) as HTMLElement[]).filter((x) => (x.textContent ?? '').includes(step)).pop(); hit?.click(); }, 300 + i * 250)); return () => timers.forEach(clearTimeout); }, []); return <>{children}</>; }
const pages: Record<string, () => ReactNode> = {
  n1: () => <Press steps={['主堂']}><JoinGate /></Press>, n2: () => <Press steps={['主堂', '我的小組', '豐盛', '開始讀經']}><JoinGate /></Press>, n3: () => <Press steps={['主堂', '我的小組', '尚未加入小組', '開始讀經']}><JoinGate /></Press>,
  n4: () => <Press steps={['我的名字', '=王小明', '存名字']}><View style={frame}><ProfileScreen /></View></Press>,
  n5: () => <Reader alone quiz={null} />,
  z1: () => <Reader quiz={OPEN} sheet="look" />, z2: () => <Press steps={['我的名字', '=王小明', '存名字']}><View style={frame}><ProfileScreen /></View></Press>, z3: () => <><Reader quiz={OPEN} /><OwnNameGate /></>, z4: () => <View style={{ ...frame, padding: 16, backgroundColor: theme.colors.background }}><OldNames /></View>,
  s1: () => <Reader quiz={OPEN} sheet="more" />, s2: () => <><Reader quiz={OPEN} /><ShareSheet onClose={nothing} /></>,

  a2: () => <View style={frame}><SignInScreen baseUrl="" /></View>, a4: () => <JoinGate />,
  b2: () => <Reader quiz={OPEN} />, b3: () => <Reader quiz={OPEN} end />, b4: () => <Reader quiz={OPEN} done />, b5: () => <Reader quiz={EIGHT} done />,
  b6: () => <View style={frame}><Reader quiz={OPEN} /><QuizGroupAsk quiz={{ ask: { client: { getIdentity: async () => ({ identity: { name: '', group: null }, groupOptions: ['十二籃小組', '蒙愛小組', '彩虹小組', '晨光小組', '路得小組', '美言小組', '敞開小組', '加百列小組', '以琳小組', '以斯帖小組', '豐盛小組', '啟發 課程/小組', '阿爾法', '愛加倍', '園區慕道', '活石小組', 'Good News小組', '讚美小組', '鴻磐小組', '活石婦女讀書會', '應許小組', '起笑(酵)3.0', '為祭', '結果小組', '但以理小組', '青年部', '尚未加入小組'], stale: false }) } as never, date: today }, answerAsk: nothing }} /></View>,
  b8: () => over(<Reader quiz={NO} done />, { title: '今天的題目還沒開放', body: '開放時會通知你。', primary: '好' }),
  b9: () => <Reader quiz={OPEN} done date="2027-02-12" refs={['PSA.19', 'PSA.20']} notice={<CatchUpBar date="2027-02-12" onToday={nothing} />} />,
  b10: () => <Reader quiz={EIGHT} done date="2027-02-04" refs={['PSA.1', 'PSA.2', 'PSA.3']} notice={<CatchUpBar date="2027-02-04" onToday={nothing} />} feedback={<Toast />} />,
  b12: () => <><Reader quiz={OPEN} /><ReadingPlanSheet visible onClose={nothing} onSelectDate={nothing} quizDays={quizDays} /></>, b14: () => <><Reader quiz={OPEN} /><ReadingPlanSheet visible startLeft onClose={nothing} onSelectDate={nothing} quizDays={quizDays} /></>,
  k1: () => <Reader quiz={OPEN} sheet="more" />, k2: () => <Reader quiz={OPEN} sheet="look" />,
  b13: () => <View style={frame}><Reader quiz={NO} /><Invite /></View>,
  c1: () => <Form />, c3: () => <Form answered />,
  h1: () => <View style={{ ...frame, backgroundColor: theme.colors.background }}><Head title="公告" /><View style={{ padding: 12, paddingTop: 8, paddingBottom: 8 }}><Segments label="" items={[['main', '主堂'], ['youth', '青年堂']]} value="youth" onChange={nothing} /></View><PlacePin place={PLACES.youth} /><AnnouncementBoard announcement={NEWS as never} status="fresh" onRetry={nothing} onOpen={nothing} registration={null} /><Tabs on={0} /></View>,
  c5: () => over(<Reader quiz={EIGHT} done />, { title: '今天 8 分', body: '這支手機沒有這份的對錯。在 LINE 答的，請看 LINE 的表單。', primary: '好' }),
  c6: () => over(<View style={{ flex: 1, backgroundColor: '#EDE7F6' }}><View style={{ height: 52, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}><View style={{ position: 'absolute', left: 14 }}><MaterialCommunityIcons name="close" size={23} color={theme.colors.ink} /></View><Text style={{ fontSize: 18, fontWeight: '800' }}>2/17 答題</Text></View></View>, { title: '還沒送出', body: '答過的先幫你留著。', primary: '繼續答', secondary: '先離開' }),
  c7: () => over(<Reader quiz={OPEN} done />, { title: '沒有連上網路', body: '連上以後再按一次。', primary: '再試一次', secondary: '關閉' }),
  c8: () => <Reader quiz={null} date={SUNDAY} refs={[]} rest={{ title: '今天是主日', body: '沒有讀經進度。' }} />, c9: () => <Reader quiz={OPEN} date={SUNDAY} refs={[]} rest={{ title: '今天是主日', body: '沒有讀經進度，有題目可以答。' }} />,
  d3: () => <Points />, d4: () => <Points press={['每月']} />, d5: () => <Points press={['豐盛小組']} />, d6: () => <Points press={['豐盛小組', '每月']} />, d7: () => <Points press={['全教會']} />, d8: () => <Points press={['全教會', '每月']} />, d12: () => <Points />,
  d13: () => <View style={frame}><Head /><OwnBranch view={points('2027-02')} onExport={nothing} /><Tabs on={2} /></View>,
  g11: () => <Points down />, g12: () => <Points press={['豐盛小組']} down />, g13: () => <Points press={['全教會']} down />,
  e2: () => <Friends />, e3: () => <View style={frame}><AddFriendPage client={{ createFriendQr: async () => ({ token: 'a'.repeat(43), expiresAt: Date.parse(`${today}T05:00:00Z`) }) } as never} notice={null} onBack={nothing} onScan={nothing} /><Tabs on={2} /></View>, e4: () => <View style={frame}><AddFriendPage client={{ createFriendQr: async () => ({ token: 'a'.repeat(43), expiresAt: Date.parse(`${today}T05:00:00Z`) }) } as never} notice="陳家安" onBack={nothing} onScan={nothing} /><Tabs on={2} /></View>,
  e5: () => <View style={frame}><ScanPage onBack={nothing}><View style={{ flex: 1, borderRadius: 20, backgroundColor: '#fff' }} /></ScanPage></View>, e6: () => <Friends added="b" />, e7: () => <Friends who="b" />,
  e8: () => over(<Friends who="b" />, { title: '移除林以諾？', body: '你們會看不到對方的積分。', primary: '移除好友', danger: true, secondary: '取消' }),
  f2: () => <View style={frame}><AccountScreen /></View>, f3: () => <Wheel />, f4: () => <View style={frame}><ProfileScreen /></View>, f5: () => <Down><AccountScreen /></Down>,
};
const root = document.getElementById('root')!; root.style.position = 'relative';
createRoot(root).render(<>{(pages[page] ?? (() => <Text>{page}?</Text>))()}</>);
