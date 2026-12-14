import { existsSync, readFileSync } from 'node:fs';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { describe, expect, it, vi } from 'vitest';

// 答題 v2 的畫面 (光佑 2026-12-13): 我的小組只在我的帳戶改、積分卡「答題｜讀經」、一起答題卡只寫人數。
const primitive = vi.hoisted(() => (name: string) => (props: { children?: unknown }) => require('react').createElement(name, props, props.children));
vi.mock('react-native', () => ({ Pressable: primitive('Pressable'), Text: primitive('Text'), View: primitive('View'), StyleSheet: { create: (value: unknown) => value } }));
vi.mock('react-native-svg', () => { const el = (name: string) => (props: { children?: unknown }) => require('react').createElement(name, props, props.children); return { default: el('Svg'), Path: el('Path'), Circle: el('Circle'), G: el('G'), Line: el('Line'), Polyline: el('Polyline'), Rect: el('Rect'), Text: el('SvgText') }; });

import type { GroupAnsweringView } from '../../src/domain/quiz';
import { parseScoreHistory, type ScoreHistory } from '../../src/services/devotionClient';
import type { GroupReading } from '../../src/services/devotionClient';
import type { QuizClient } from '../../src/services/quizClient';
import { ANSWERING_UNREAD_TEXT, GroupAnswerCard, GroupAnswerSection } from '../../src/ui/gamification/GroupAnswerCard';
import { GroupPrizeCard, GroupReadingCard } from '../../src/ui/gamification/GroupReadingCard';
import { ScoreHistoryCard } from '../../src/ui/gamification/ScoreHistoryCard';
import { answerSides, answerTitle, answerTrend, answersLine, dotReadout, HIDDEN_COUNT, nearestDot, SUNDAY_COUNT, tileValue } from '../../src/ui/gamification/groupAnswerModel';
import { quizDaysLine, quizHistoryView } from '../../src/ui/gamification/scoreHistoryModel';
import { GROUP_REQUIRED_NOTICE, GROUP_STALE_NOTICE, groupNotice, groupRow } from '../../src/ui/quiz/quizModel';

const source = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
function render(element: React.ReactElement) {
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => { tree = TestRenderer.create(element); });
  return tree;
}
const textOf = (node: TestRenderer.ReactTestInstance | string): string => typeof node === 'string' ? node : node.children.map(textOf).join('');
const texts = (tree: TestRenderer.ReactTestRenderer) => tree.root.findAll((node) => String(node.type) === 'Text' && String(node.parent?.type) !== 'Text').map(textOf);
const tabs = (tree: TestRenderer.ReactTestRenderer) => tree.root.findAll((node) => String(node.type) === 'Pressable' && node.props.accessibilityRole === 'tab');
const tab = (tree: TestRenderer.ReactTestRenderer, label: string) => tabs(tree).find((node) => node.props.accessibilityLabel === label)!;

// 2026-12-13 is a Sunday; 12/12 a Saturday.
const groupView: GroupAnsweringView = {
  scope: 'group', groupName: '應許', myGroup: '應許', month: '2026-12', today: '2026-12-10', todayReaders: 7, yesterdayReaders: null,
  days: [
    { date: '2026-12-01', readers: 5 }, { date: '2026-12-02', readers: 6 }, { date: '2026-12-03', readers: null }, { date: '2026-12-04', readers: 4 },
    { date: '2026-12-05', readers: 8 }, { date: '2026-12-07', readers: 9 }, { date: '2026-12-08', readers: 6 }, { date: '2026-12-09', readers: null }, { date: '2026-12-10', readers: 7 },
  ],
  monthReads: 45, busiest: null, qualifyingDays: 0, prizes: [], myDaysThisMonth: 0, metric: 'quiz',
};

describe('我的小組：只顯示，只在我的帳戶改', () => {
  it('帳戶頁那一列：有小組是「改」，沒選是「選」，表單改了組名是「請重選」', () => {
    expect(groupRow({ identity: { group: '應許' }, stale: false })).toEqual({ value: '應許', action: '改', warn: false });
    expect(groupRow({ identity: { group: null }, stale: false })).toEqual({ value: '還沒選', action: '選', warn: false });
    expect(groupRow({ identity: { group: '應許' }, stale: true })).toEqual({ value: '應許 · 請重選', action: '重選', warn: true });
  });

  it('答題頁只說去哪裡選：沒選、組名改了、送出被擋', () => {
    const day = (group: string | null, groupStale = false) => ({ identity: { name: '王小明', group }, groupStale });
    expect(groupNotice(day('應許'))).toBeNull();
    expect(groupNotice(day(null))).toBe(GROUP_REQUIRED_NOTICE);
    expect(groupNotice(day(null, true))).toBe(GROUP_STALE_NOTICE);
    expect(groupNotice(day('應許'), 'QUIZ_GROUP_STALE')).toBe(GROUP_STALE_NOTICE);
    expect(groupNotice(day('應許'), 'QUIZ_GROUP_REQUIRED')).toBe(GROUP_REQUIRED_NOTICE);
    expect(GROUP_REQUIRED_NOTICE).toBe('先到我的帳戶選小組');
    expect(GROUP_STALE_NOTICE).toBe('你的小組名稱改了，先到我的帳戶重選');
  });

  it('答題頁沒有身分面板了：chip 和「去選」都進我的帳戶', () => {
    const screen = source('src/ui/quiz/QuizScreen.tsx');
    for (const gone of ['IdentitySheet', 'identityOpen', 'groupChanged', 'GroupPicker', 'TextInput', 'saveIdentity']) expect(screen).not.toContain(gone);
    expect(screen).toContain("router.push('/account')");
    expect(screen.match(/onPress=\{openAccount\}/g)).toHaveLength(2);
  });

  it('帳戶頁：「朗讀聽完就算讀完」在提醒卡下面，「我的小組」在「我在哪裡聚會」正下方；面板開著時擋住自動更新', () => {
    const surface = source('src/ui/accountSurfaceComponent.tsx');
    const order = ['<ReminderSettings', '{afterReminders}', '<CongregationSetting />', '{afterCongregation}', '{adminEntry}'].map((tag) => surface.indexOf(tag));
    expect(order.every((index) => index > 0)).toBe(true);
    expect([...order].sort((left, right) => left - right)).toEqual(order);
    expect(source('app/account.tsx')).toContain('afterReminders={<ListenCompletionSetting />} afterCongregation={<><SmallGroupSetting /><NameSetting /></>}');
    const row = source('src/ui/quiz/SmallGroupSetting.tsx');
    expect(row).toContain('access.quiz');
    expect(row).toContain("useAutoUpdateHold(open, '正在選小組')");
    expect(row).toContain('GROUP_SAVE_FAILED');
  });
});

describe('積分卡：原本的圖加「答題｜讀經」', () => {
  const reading: ScoreHistory = { from: '2026-12-01', today: '2026-12-04', points: [1, 2, 2, 3], devotions: [0, 1, 1, 2], months: [{ month: '2026-12', points: 3, devotionDays: 2 }] };
  const withQuiz: ScoreHistory = { ...reading, quiz: { points: [0, 18, 18, 36], months: [{ month: '2026-12', points: 36, answeredDays: 2, formDays: 3 }] } };

  it('答題的線和長條用讀經那張圖的算法；另有一行這個月答了幾天', () => {
    expect(quizHistoryView(reading)).toBeNull();
    expect(quizHistoryView(withQuiz)).toMatchObject({ points: [0, 18, 18, 36], devotions: [0, 0, 0, 0], months: [{ month: '2026-12', points: 36, devotionDays: 0 }] });
    expect(quizDaysLine(withQuiz)).toBe('這個月答了 2 天，共 3 天有題目');
    expect(quizDaysLine(reading)).toBeNull();
  });

  it('後端多回的 quiz 欄位讀得進來；長度對不上或舊後端沒有，就當沒有', () => {
    expect(parseScoreHistory(withQuiz)?.quiz?.points).toEqual([0, 18, 18, 36]);
    expect(parseScoreHistory(reading)).not.toHaveProperty('quiz');
    expect(parseScoreHistory({ ...withQuiz, quiz: { points: [0, 18], months: [] } })).not.toHaveProperty('quiz');
  });

  it('有答題的人：預設「答題」，沒有靈修；切「讀經」跟現在一樣', () => {
    const tree = render(React.createElement(ScoreHistoryCard, { history: withQuiz }));
    expect(tabs(tree).map((node) => node.props.accessibilityLabel)).toEqual(['答題', '讀經', '總積分', '每月']);
    expect(tab(tree, '答題').props.accessibilityState).toEqual({ selected: true });
    expect(texts(tree)).toContain('36 分');
    expect(texts(tree)).toContain('答題積分 36 分');
    expect(texts(tree)).toContain('這個月答了 2 天，共 3 天有題目');
    expect(texts(tree).some((text) => text.includes('靈修'))).toBe(false);
    act(() => { tab(tree, '每月').props.onPress(); });
    expect(texts(tree)).toContain('本月 36 分');
    act(() => { tab(tree, '讀經').props.onPress(); });
    expect(texts(tree)).toContain('本月 3 分');
    expect(texts(tree)).toContain('靈修');
    expect(texts(tree).some((text) => text.includes('這個月答了'))).toBe(false);
  });

  it('沒有答題的人：卡完全不變，沒有切換鈕', () => {
    const tree = render(React.createElement(ScoreHistoryCard, { history: reading }));
    expect(tabs(tree).map((node) => node.props.accessibilityLabel)).toEqual(['總積分', '每月']);
    expect(texts(tree)).toEqual(['總積分', '每月', '從第一天到今天', '3 分', '讀經積分 3 分', '靈修 2']);
  });

  it('MyPointsCard 刪掉了，積分頁不再讀 quiz-summary', () => {
    expect(existsSync(new URL('../../src/ui/quiz/MyPointsCard.tsx', import.meta.url))).toBe(false);
    expect(source('app/(tabs)/progress.tsx')).not.toContain('MyPointsCard');
    expect(source('src/services/quizClient.ts')).not.toContain('quiz-summary');
  });
});

describe('一起答題卡：只寫人數加每天走勢', () => {
  // 小組那一格拿掉 (光佑 2026-12-14「小組的那個積分 tab 拿掉」).
  it('切換鈕：青年堂是 青年堂｜全教會，有沒有小組都一樣；主堂只有全教會，沒有切換鈕', () => {
    expect(answerSides('youth', true)).toEqual(['youth', 'main']);
    expect(answerSides('main', true)).toEqual(['main']);
    expect(answerSides('youth', false)).toEqual(['youth', 'main']);
    expect(answerSides('main', false)).toEqual(['main']);
    expect(answerTitle(groupView)).toBe('應許一起答題');
    expect(answerTitle({ scope: 'youth' })).toBe('青年堂一起答題');
    expect(answerTitle({ scope: 'main' })).toBe('全教會一起答題');
  });

  it('兩格：有數字寫 N 人答了；藏起來的一律「人數先不顯示」；週日寫「週日沒有題目」', () => {
    expect(tileValue('2026-12-10', 7)).toEqual({ number: '7', text: ' 人答了' });
    expect(tileValue('2026-12-10', null)).toEqual({ number: null, text: HIDDEN_COUNT });
    expect(tileValue('2026-12-13', null)).toEqual({ number: null, text: SUNDAY_COUNT });
    expect(HIDDEN_COUNT).toBe('人數先不顯示');
  });

  it('累積只有一句話一個數字；過去的月份去掉「到今天」', () => {
    const line = answersLine(groupView);
    expect(`${line.lead}${line.reads}${line.tail}`).toBe('12 月到今天一起答了 45 人次');
    const past = answersLine({ month: '2026-11', today: '2026-12-10', monthReads: 211 });
    expect(`${past.lead}${past.reads}${past.tail}`).toBe('11 月一起答了 211 人次');
  });

  it('走勢：週日不在橫軸上 (週六接週一)；沒有數字的日子不畫點、線在那裡斷開；今天的點標出來', () => {
    const trend = answerTrend(groupView);
    expect(trend.dots.map((dot) => dot.date)).toEqual(['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-05', '2026-12-07', '2026-12-08', '2026-12-10']);
    // 12/1–12/2 | (12/3 hidden) | 12/4, 12/5, 12/7, 12/8 | (12/9 hidden) | 12/10 alone: a dot, no line.
    expect(trend.lines).toHaveLength(2);
    expect(trend.lines[0].split(' ')).toHaveLength(2);
    expect(trend.lines[1].split(' ')).toHaveLength(4);
    expect(trend.dots.filter((dot) => dot.today).map((dot) => dot.date)).toEqual(['2026-12-10']);
    expect([trend.firstLabel, trend.lastLabel]).toEqual(['12/1', '12/31']);
    // Evenly spaced Monday to Saturday: Saturday 12/5 to Monday 12/7 is one step, like any other.
    const x = (date: string) => trend.dots.find((dot) => dot.date === date)!.x;
    expect(x('2026-12-07') - x('2026-12-05')).toBeCloseTo(x('2026-12-05') - x('2026-12-04'), 0);
    expect(dotReadout(trend.dots[0])).toBe('12/1 · 5 人');
    expect(nearestDot(trend.dots, x('2026-12-08') + 1)!.date).toBe('2026-12-08');
    expect(answerTrend({ ...groupView, days: [] })).toMatchObject({ dots: [], lines: [] });
  });

  it('卡片上沒有：小組總人數、比率、名次、梯隊、特優、不到 N 人、獎品', () => {
    const tree = render(React.createElement(GroupAnswerCard, { view: groupView, sides: answerSides('youth', true), onView: () => undefined }));
    const shown = texts(tree).join('｜');
    expect(texts(tree)).toContain('應許一起答題');
    expect(texts(tree)).toContain('7 人答了');
    expect(texts(tree)).toContain('人數先不顯示');
    expect(texts(tree)).toContain('12 月到今天一起答了 45 人次');
    expect(texts(tree)).toContain('每天答題的人數');
    expect(tabs(tree).map((node) => node.props.accessibilityLabel)).toEqual(['青年堂', '全教會']);
    for (const banned of ['不到', '總人數', '名次', '梯隊', '特優', '%', '團體獎', '讀經']) expect(shown).not.toContain(banned);
    // 主堂 without a small group: one side, no switch.
    const alone = render(React.createElement(GroupAnswerCard, { view: { ...groupView, scope: 'main', groupName: undefined, myGroup: null }, sides: answerSides('main', false), onView: () => undefined }));
    expect(tabs(alone)).toHaveLength(0);
    expect(texts(alone)).toContain('全教會一起答題');
  });

  it('點一下走勢讀出那天的人數', () => {
    const tree = render(React.createElement(GroupAnswerCard, { view: groupView, sides: ['group'], onView: () => undefined }));
    const plot = tree.root.find((node) => String(node.type) === 'Pressable' && node.props.accessibilityLabel === '每天答題的人數走勢');
    act(() => { plot.props.onLayout({ nativeEvent: { layout: { width: 330 } } }); });
    act(() => { plot.props.onPress({ nativeEvent: { locationX: answerTrend(groupView).dots[1].x } }); });
    expect(texts(tree)).toContain('12/2 · 6 人');
  });

  it('切換和換月交給頁面：按另一邊回報那一邊', () => {
    const asked: string[] = [];
    const tree = render(React.createElement(GroupAnswerCard, { view: groupView, sides: ['group', 'youth', 'main'], onView: (side) => asked.push(side), pendingSide: null }));
    act(() => { tab(tree, '全教會').props.onPress(); });
    expect(asked).toEqual(['main']);
  });

  it('積分頁：有答題的人讀一起答題 (一個請求)，讀經那張卡的人數和日曆不讀；讀經那張卡不再有答題的日曆分支', () => {
    const page = source('app/(tabs)/progress.tsx');
    expect(page).toContain('<GroupAnswerSection');
    expect(page).toContain("scope !== 'me' || quizOn) return;");
    expect(page).not.toContain('groupMetric');
    expect(source('src/ui/gamification/GroupReadingCard.tsx')).not.toContain("metric === 'quiz'");
    expect(source('src/services/devotionClient.ts')).not.toContain('metric');
    expect(source('src/services/quizClient.ts')).toContain('/api/points/group?metric=quiz&side=${side}&month=${month}');
  });

  it('第一次讀不到：不是整塊空白，寫「沒有讀到…請再按一次」和重試按鈕；按了再讀一次', async () => {
    let fail = true;
    const getGroupAnswering = vi.fn(async () => { if (fail) throw new Error('offline'); return groupView; });
    const props = { client: { getGroupAnswering } as unknown as QuizClient, own: 'youth' as const, today: '2026-12-10', firstMonth: '2026-11', active: true, refreshKey: 0 };
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => { tree = TestRenderer.create(React.createElement(GroupAnswerSection, props)); });
    expect(ANSWERING_UNREAD_TEXT).toBe('沒有讀到一起答題的人數，請再按一次。');
    expect(tree.root.findAll((node) => String(node.type) === 'Text' && node.props.accessibilityRole === 'alert').map(textOf)).toEqual([ANSWERING_UNREAD_TEXT]);
    expect(texts(tree)).toContain('一起答題');
    const retry = () => tree.root.find((node) => String(node.type) === 'Pressable' && node.props.accessibilityLabel === '再試一次');
    // Still failing: the line stays.
    await act(async () => { retry().props.onPress(); });
    expect(getGroupAnswering).toHaveBeenCalledTimes(2);
    // 小組那一格拿掉 (2026-12-14): my own side is asked for by name, never auto (an older server's auto was the small group).
    expect(getGroupAnswering.mock.calls.map((call) => (call as unknown[])[1])).toEqual(['youth', 'youth']);
    expect(texts(tree)).toContain(ANSWERING_UNREAD_TEXT);
    fail = false;
    await act(async () => { retry().props.onPress(); });
    expect(getGroupAnswering).toHaveBeenCalledTimes(3);
    expect(texts(tree)).toContain('應許一起答題');
    expect(texts(tree)).not.toContain(ANSWERING_UNREAD_TEXT);
    // Numbers already on screen stay when a later read fails (a return to the app): no first-read line then.
    fail = true;
    await act(async () => { tree.update(React.createElement(GroupAnswerSection, { ...props, refreshKey: 1 })); });
    expect(texts(tree)).toContain('應許一起答題');
    expect(texts(tree)).not.toContain(ANSWERING_UNREAD_TEXT);
  });
});

describe('團體獎：有答題的青年堂成員照舊看得到', () => {
  const youthReading: GroupReading = {
    scope: 'youth', month: '2026-12', today: '2026-12-10', todayReaders: 12, yesterdayReaders: 14,
    days: [{ date: '2026-12-09', readers: 14 }, { date: '2026-12-10', readers: 12 }], monthReads: 131, busiest: { date: '2026-12-09', readers: 14 }, qualifyingDays: 15,
    prizes: [{ id: 'beanbag', name: '新的懶骨頭', icon: 'beanbag', members: 15, months: 2, qualifiedThisMonth: 4, achievedMonths: 1 }, { id: 'sofa', name: '新沙發', icon: 'sofa', members: 25, months: 3, qualifiedThisMonth: 4, achievedMonths: 0 }],
    myDaysThisMonth: 6,
  };
  const prizeLines = (tree: TestRenderer.ReactTestRenderer) => { const all = texts(tree); return all.slice(all.indexOf('團體獎')); };

  it('獎品區塊跟讀經那張卡裡的一模一樣 (同一個元件、同一份資料)，只是沒有讀經人數和日曆', () => {
    const card = render(React.createElement(GroupReadingCard, { view: youthReading, own: 'youth' }));
    const alone = render(React.createElement(GroupPrizeCard, { view: youthReading }));
    expect(texts(alone)).toEqual(prizeLines(card));
    expect(texts(alone)).toContain('團體獎');
    expect(texts(alone)).toContain('新的懶骨頭');
    expect(texts(alone)).toContain('1/2 個月');
    expect(texts(alone)).toContain('12 月已有 4/15 人讀滿 15 天');
    // 我這個月讀了幾天, as the reading card says it.
    expect(texts(alone).some((line) => line.includes('6'))).toBe(true);
    const shown = texts(alone).join('｜');
    for (const absent of ['一起讀經', '人讀了', '每一格是那天讀經的人數', '不到 2 人', '昨天']) expect(shown).not.toContain(absent);
    expect(alone.root.findAll((node) => String(node.type) === 'Pressable')).toHaveLength(0);
    const source_ = source('src/ui/gamification/GroupReadingCard.tsx');
    expect(source_.match(/<GroupPrizes /g)).toHaveLength(2);
  });

  it('沒有獎品 (主堂) 就不畫', () => {
    expect(render(React.createElement(GroupPrizeCard, { view: { ...youthReading, scope: 'main', prizes: [] } })).toJSON()).toBeNull();
  });

  it('積分頁：有答題的青年堂成員另外讀自己那一邊這個月的 getGroupReading，只畫獎品；主堂不讀', () => {
    const page = source('app/(tabs)/progress.tsx');
    expect(page).toContain("scope !== 'me' || !quizOn || ownSide !== 'youth') return;");
    expect(page).toContain('devotionClient.getGroupReading(today.slice(0, 7))');
    expect(page).toMatch(/<GroupAnswerSection[^\n]*\/>\s*\{ownSide === 'youth' && groupPrizes\?\.scope === 'youth' \? <GroupPrizeCard view=\{groupPrizes\} \/> : null\}/);
    // A member signing out takes their prize numbers with them.
    expect(page).toMatch(/setGroupReading\(null\); setGroupPrizes\(null\);/);
  });
});

describe('朗讀聽完就算讀完：接線', () => {
  it('只在 Android 開，原因寫在同一處；開關和判定共用一個常數', () => {
    const stores = source('src/ui/listenCompletionStores.ts');
    expect(stores).toContain("export const LISTEN_COMPLETION_AVAILABLE = Platform.OS === 'android';");
    expect(stores).toMatch(/Android only in this version: background playback and its progress events have not been verified on iOS/);
    expect(source('src/ui/ListenCompletionSetting.tsx')).toContain('if (!LISTEN_COMPLETION_AVAILABLE || !memberId || !snapshot.ready) return null;');
    expect(source('src/ui/useListenCompletion.ts')).toContain('const on = LISTEN_COMPLETION_AVAILABLE && memberId !== null && preference.ready && preference.preferences.enabled;');
  });

  it('開關的字；預設開 (沿用接續讀經那個開關的存法，另一個 key)', async () => {
    const setting = source('src/ui/ListenCompletionSetting.tsx');
    expect(setting).toContain("'朗讀聽完就算讀完'");
    expect(setting).toContain("'從頭聽完今天每一章，就幫你完成讀經'");
    const { createReaderAutoplayPreferencesStore, LISTEN_COMPLETION_KEY } = await import('../../src/services/readerAutoplayPreferences');
    const keys: string[] = [];
    const store = createReaderAutoplayPreferencesStore({ getItem: async () => null, setItem: async (key) => { keys.push(key); } }, LISTEN_COMPLETION_KEY);
    await store.load('m');
    expect(store.getSnapshot('m').preferences.enabled).toBe(true);
    await store.update('m', false);
    expect(store.getSnapshot('m').preferences.enabled).toBe(false);
    expect(keys).toEqual(['qingmu.reader.listen-completes.v1.m-6d']);
  });

  it('聽完走的是按鈕同一個 complete()；每一天只自動一次；進度來自播放器自己的事件', () => {
    const hook = source('src/ui/useListenCompletion.ts');
    expect(hook).toContain('if (now.completed) { listenedChapters.markAutoCompleted(now.memberId, now.date, false); return; }');
    expect(hook).toMatch(/if \(!now\.canComplete \|\| listenedChapters\.autoCompleted\(now\.memberId, now\.date\) \|\| !listenedChapters\.dayListened\(now\.memberId, now\.date, now\.references\)\) return;\s+listenedChapters\.markAutoCompleted\(now\.memberId, now\.date\);\s+now\.complete\(\);/);
    const reader = source('app/(tabs)/reader.tsx');
    expect(reader).toContain('complete: onComplete,');
    expect(reader).toContain('onNarrationStatus={listenCompletion.onNarrationStatus}');
    expect(reader).toContain('date: selectedDate,');
    const controls = source('src/ui/ChapterAudioControls.tsx');
    expect(controls).toMatch(/addListener\('playbackStatusUpdate', status => \{[\s\S]{0,400}onNarrationStatus\(chapterUsfm, \{\s+atMs: Date\.now\(\), position: status\.currentTime, playing: status\.playing === true, rate:/);
  });
});
