import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { QuizPointsMonth } from '../../domain/quiz';
import type { QuizClient } from '../../services/quizClient';
import { subscribeAppActive } from '../../services/appVisibility';
import { theme } from '../Theme';
import { BranchArt, ForestArt, TreeArt } from '../watercolor/Watercolor';
import { boardCells, boardNumbers, fruitSizes, shiftBoardMonth, shortNumber, type BoardWho } from './pointsBoardModel';
import { ClimbChart, MonthChart } from './ScoreCharts';

/**
 * 積分 (光佑 2026-12-24, 第十七版): 我, my small group and 全教會 in one shape. One number, 累積 or 每月, the month's squares,
 * and what has grown from it at the bottom. Reading has no points of its own: the form counts it, and here it is the leaves.
 */
export interface PointsBoardProps {
  client: Pick<QuizClient, 'getPoints'> | null;
  today: string;
  active: boolean;
  /** Goes up when a form just answered was looked for (useDayQuiz): read again. */
  checked?: number;
  /** A square of 我: that day in the reader, with its chapters and its 答題. */
  onOpenDay: (date: string) => void;
  onExport: () => void;
}
interface Kept { client: PointsBoardProps['client']; months: Record<string, QuizPointsMonth> }
const NOTHING: Record<string, QuizPointsMonth> = {};
// The last numbers this member saw, kept while the app runs: the page opens with them and then reads again.
let remembered: Kept = { client: null, months: {} };

export function PointsBoard({ client, today, active, checked = 0, onOpenDay, onExport }: PointsBoardProps) {
  const [who, setWho] = useState<BoardWho>('me');
  const [byMonth, setByMonth] = useState(false);
  const thisMonth = today.slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const [kept, setKept] = useState<Kept>(remembered);
  // The next member who signs in never sees the last one's.
  const views = kept.client === client ? kept.months : NOTHING;
  const [failed, setFailed] = useState(false);
  const read = useCallback(() => {
    if (!client) return () => undefined;
    let current = true;
    client.getPoints(month).then((view) => { if (!current) return; setKept((seen) => remembered = { client, months: { ...(seen.client === client ? seen.months : NOTHING), [month]: view } }); setFailed(false); }, () => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [client, month]);
  useEffect(() => {
    if (!active) return;
    let stop = read();
    const unsubscribe = subscribeAppActive(() => { stop(); stop = read(); });
    return () => { stop(); unsubscribe(); };
  }, [active, read, checked]);
  const view = views[month], latest = views[thisMonth] ?? view;
  if (!latest) return <View style={styles.page}><Text style={styles.note}>{failed ? '沒有讀到積分，請檢查網路。' : '正在載入積分…'}</Text>
    {failed ? <Pressable accessibilityRole="button" onPress={read} style={styles.retry}><Text style={styles.retryText}>再試一次</Text></Pressable> : null}</View>;
  const tabs: Array<[BoardWho, string]> = [['me', '我'], ...(latest.group ? [['group', latest.group] as [BoardWho, string]] : []), ['church', '全教會']];
  const shown = who === 'group' && !latest.group ? 'me' : who;
  return <ScrollView style={styles.scroll} contentContainerStyle={styles.page}>
    <Segments label="看誰的" items={tabs} value={shown} onChange={setWho} />
    <Score view={latest} who={shown} byMonth={byMonth} onChange={setByMonth} />
    <Month month={month} today={today} who={shown} view={view} failed={failed && !view} onMonth={setMonth} onOpenDay={onOpenDay} />
    <Grown view={latest} who={shown} onExport={onExport} />
  </ScrollView>;
}

function Segments<T extends string>({ label, items, value, onChange, small = false }: { label: string; items: ReadonlyArray<readonly [T, string]>; value: T; onChange: (value: T) => void; small?: boolean }) {
  return <View accessibilityRole="tablist" accessibilityLabel={label} style={[styles.switch, small && styles.switchSmall]}>{items.map(([key, name]) =>
    <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: value === key }} accessibilityLabel={name} hitSlop={small ? 8 : 0} onPress={() => onChange(key)} style={[styles.side, small && styles.sideSmall, value === key && styles.sideOn]}>
      <Text numberOfLines={1} style={[styles.sideText, small && styles.sideTextSmall, value === key && styles.sideTextOn]}>{name}</Text></Pressable>)}</View>;
}

const VIEWS = [['climb', '累積'], ['month', '每月']] as const;
const Score = memo(function Score({ view, who, byMonth, onChange }: { view: QuizPointsMonth; who: BoardWho; byMonth: boolean; onChange: (byMonth: boolean) => void }) {
  const numbers = useMemo(() => boardNumbers(view, who), [view, who]);
  return <View style={styles.card}>
    <View style={styles.row}>
      <View accessible accessibilityLabel={`${numbers.label} ${numbers.value} ${numbers.unit}`} style={styles.total}>
        <Text style={styles.totalLabel}>{numbers.label}</Text>
        <Text numberOfLines={1} adjustsFontSizeToFit style={styles.totalValue}>{shortNumber(numbers.value)}<Text style={styles.totalUnit}>{` ${numbers.unit}`}</Text></Text>
      </View>
      <Segments small label="累積或每月" items={VIEWS} value={byMonth ? 'month' : 'climb'} onChange={(value) => onChange(value === 'month')} />
    </View>
    {numbers.climb.length === 0 ? <Text style={styles.empty}>{who === 'me' ? '答完今天的題目，\n這裡就開始累積。' : '還沒有人答題。'}</Text>
      : byMonth ? <MonthChart months={numbers.months} unit={numbers.unit} /> : <ClimbChart climb={numbers.climb} today={view.today} unit={numbers.unit} />}
  </View>;
});

const LEGENDS: Record<BoardWho, string> = { me: '有數字的答過了。白框還沒答，點一下就去那一天。', group: '每格：小組那天一共幾分', church: '每格：那天幾個人答題。上面：同一個人只算一次。' };
const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
const Month = memo(function Month({ month, today, who, view, failed, onMonth, onOpenDay }: { month: string; today: string; who: BoardWho; view: QuizPointsMonth | undefined; failed: boolean; onMonth: (month: string) => void; onOpenDay: (date: string) => void }) {
  const weeks = useMemo(() => boardCells(month, today, who, view), [month, today, who, view]);
  return <View style={styles.card}>
    <View style={styles.row}>
      <Text accessibilityRole="header" style={styles.title}>{`${Number(month.slice(5))} 月`}</Text>
      <View style={styles.steps}>
        <Step label="上個月" icon="chevron-left" onPress={() => onMonth(shiftBoardMonth(month, -1))} />
        <Step label="下個月" icon="chevron-right" disabled={month >= today.slice(0, 7)} onPress={() => onMonth(shiftBoardMonth(month, 1))} />
      </View>
    </View>
    <View style={styles.week}>{WEEK.map((name) => <Text key={name} style={styles.weekday}>{name}</Text>)}</View>
    {weeks.map((week, index) => <View key={index} style={styles.week}>{week.map((cell, column) => cell === null ? <View key={column} style={styles.blank} /> :
      <Pressable key={cell.date} disabled={!cell.canOpen} accessibilityRole={cell.canOpen ? 'button' : 'text'} accessibilityLabel={cell.label} onPress={() => onOpenDay(cell.date)}
        style={[styles.cell, cell.state === 'done' ? styles.done : cell.state === 'open' ? styles.open : styles.idle, cell.date === today && styles.today]}>
        <Text style={styles.day}>{cell.day}</Text>
        {cell.mark === 'check' ? <MaterialCommunityIcons name="check" size={16} color={theme.colors.ink} /> : cell.mark ? <Text numberOfLines={1} style={styles.mark}>{cell.mark}</Text> : <View style={styles.noMark} />}
      </Pressable>)}</View>)}
    <Text style={styles.legend}>{failed ? '這個月沒有讀到，請檢查網路。' : LEGENDS[who]}</Text>
  </View>;
});

const Grown = memo(function Grown({ view, who, onExport }: { view: QuizPointsMonth; who: BoardWho; onExport: () => void }) {
  const mine = useMemo(() => fruitSizes(view.trend.mine), [view.trend.mine]), ours = useMemo(() => fruitSizes(view.trend.group, 40), [view.trend.group]);
  const title = who === 'me' ? '我的枝子' : who === 'group' ? `${view.group?.replace(/小組$/, '')}的樹` : '全教會的森林';
  return <View style={styles.card}>
    <View style={styles.row}>
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      {who === 'me' ? <Pressable accessibilityRole="button" accessibilityLabel="匯出讀經卡" hitSlop={8} onPress={onExport} style={styles.link}><Text style={styles.linkText}>匯出讀經卡 ›</Text></Pressable> : <Text style={styles.linkText}>{view.today.slice(0, 4)}</Text>}
    </View>
    {who === 'me' ? <BranchArt daysRead={view.leaves.mine} scores={mine} /> : who === 'group' ? <TreeArt name={view.group ?? ''} points={view.groupPoints ?? 0} daysRead={view.leaves.group} scores={ours} />
      : <ForestArt points={view.forest.points} mine={view.forest.mine} name={view.group} />}
    <Text style={styles.legend}>{who === 'me' ? `葉子：讀經 ${view.leaves.mine} 天　果子：答題 ${mine.length} 天，分數越高越大` : who === 'group' ? '樹：小組一共幾分　葉子：大家讀經\n果子：一天一顆，分數越高越大' : '一棵樹是一個小組，分數越高，樹越高'}</Text>
  </View>;
});

const Step = ({ label, icon, disabled = false, onPress }: { label: string; icon: 'chevron-left' | 'chevron-right'; disabled?: boolean; onPress: () => void }) =>
  <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} hitSlop={6} style={[styles.step, disabled && styles.stepOff]}><MaterialCommunityIcons name={icon} size={24} color={theme.colors.primaryText} /></Pressable>;

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: theme.colors.background },
  page: { paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.sm, paddingBottom: theme.spacing.lg, gap: theme.spacing.sm },
  note: { color: theme.colors.muted, fontSize: 16, textAlign: 'center', padding: theme.spacing.lg },
  retry: { alignSelf: 'center', minHeight: 48, justifyContent: 'center', paddingHorizontal: theme.spacing.xl, borderRadius: theme.radius.button, backgroundColor: theme.colors.primary },
  retryText: { color: theme.colors.white, fontSize: 16, fontWeight: '800' },
  switch: { flexDirection: 'row', backgroundColor: theme.colors.surface, borderRadius: theme.radius.card, borderWidth: 1, borderColor: theme.colors.border, padding: 3 }, switchSmall: { borderRadius: 12, width: 142 },
  side: { flex: 1, minHeight: 42, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }, sideSmall: { minHeight: 32, borderRadius: 9 }, sideOn: { backgroundColor: theme.colors.primarySoft },
  sideText: { color: theme.colors.muted, fontSize: 16, fontWeight: '700' }, sideTextSmall: { fontSize: 14 }, sideTextOn: { color: theme.colors.primaryText, fontWeight: '800' },
  card: { backgroundColor: theme.colors.surface, borderRadius: theme.radius.card, paddingVertical: theme.spacing.sm, paddingHorizontal: theme.spacing.md, gap: theme.spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.sm },
  total: { flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: 7 }, totalLabel: { color: theme.colors.ink, fontSize: 15, fontWeight: '700' },
  totalValue: { flexShrink: 1, color: theme.colors.primaryText, fontSize: 34, lineHeight: 42, fontWeight: '800' }, totalUnit: { fontSize: 16 },
  empty: { color: theme.colors.muted, fontSize: 16, lineHeight: 25, textAlign: 'center', paddingVertical: 34 },
  title: { flexShrink: 1, color: theme.colors.primaryText, fontSize: 18, fontWeight: '800' }, link: { minHeight: 32, justifyContent: 'center' }, linkText: { color: theme.colors.primaryText, fontSize: 15, fontWeight: '800' },
  steps: { flexDirection: 'row', gap: theme.spacing.sm }, step: { width: 44, height: 36, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }, stepOff: { opacity: 0.35 },
  week: { flexDirection: 'row', gap: 4 }, weekday: { flex: 1, textAlign: 'center', color: theme.colors.muted, fontSize: 12 }, blank: { flex: 1 },
  cell: { flex: 1, height: 42, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 1.6, borderColor: 'transparent' },
  done: { backgroundColor: theme.colors.primarySoft }, open: { backgroundColor: theme.colors.white, borderColor: theme.colors.borderStrong }, idle: { backgroundColor: theme.colors.surfaceMuted }, today: { borderColor: theme.colors.ink, borderWidth: 2.4 },
  day: { color: theme.colors.muted, fontSize: 11, lineHeight: 13 }, mark: { color: theme.colors.ink, fontSize: 16, lineHeight: 20, fontWeight: '800' }, noMark: { height: 20 },
  legend: { color: theme.colors.muted, fontSize: 13, lineHeight: 19, paddingTop: 2 },
});
