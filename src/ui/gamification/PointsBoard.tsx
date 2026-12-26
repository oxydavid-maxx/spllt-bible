import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { QuizPointsMonth } from '../../domain/quiz';
import type { QuizClient } from '../../services/quizClient';
import { subscribeAppActive } from '../../services/appVisibility';
import { Segments } from '../Segments';
import { theme } from '../Theme';
import { roomFor } from '../textSize';
import { BranchArt, ForestArt, TreeArt } from '../watercolor/Watercolor';
import { boardCells, boardNumbers, fruitSizes, shiftBoardMonth, shortNumber, type BoardWho } from './pointsBoardModel';
import { ClimbChart, MonthChart } from './ScoreCharts';
import { ThanksCard, type GiftClient } from './ThanksCard';
import { THANKS_COLOURS, type ThanksTier } from '../thanks/thanks2026';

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
  /** 我, until 2027-02-01: the thank-you for 2026 (ThanksCard). */
  gifts?: { client: GiftClient; memberId: string } | null;
  /** 我, all of 2027: a gold or silver edge on one's own score (thanks2026). */
  tier?: ThanksTier | null;
}
interface Kept { client: PointsBoardProps['client']; months: Record<string, QuizPointsMonth> }
const NOTHING: Record<string, QuizPointsMonth> = {};
// The last numbers this member saw, kept while the app runs: the page opens with them and then reads again.
let remembered: Kept = { client: null, months: {} };

export function PointsBoard({ client, today, active, checked = 0, onOpenDay, onExport, gifts = null, tier = null }: PointsBoardProps) {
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
    {shown === 'me' && gifts ? <ThanksCard key={gifts.memberId} client={gifts.client} memberId={gifts.memberId} today={today} points={latest.points2026} active={active} /> : null}
    <Score view={latest} who={shown} tier={shown === 'me' ? tier : null} byMonth={byMonth} onChange={setByMonth} />
    <Month month={month} today={today} who={shown} view={view} failed={failed && !view} onMonth={setMonth} onOpenDay={onOpenDay} />
    <Grown view={latest} who={shown} onExport={onExport} />
  </ScrollView>;
}


const VIEWS = [['climb', '累積'], ['month', '每月']] as const;
const Score = memo(function Score({ view, who, tier, byMonth, onChange }: { view: QuizPointsMonth; who: BoardWho; tier: ThanksTier | null; byMonth: boolean; onChange: (byMonth: boolean) => void }) {
  const numbers = useMemo(() => boardNumbers(view, who), [view, who]);
  return <View style={[styles.card, tier && [styles.thanked, { backgroundColor: THANKS_COLOURS[tier].soft, borderColor: THANKS_COLOURS[tier].line }]]}>
    <View style={[styles.row, styles.scoreRow]}>
      <View accessible accessibilityLabel={`${numbers.label} ${numbers.value} ${numbers.unit}`} style={styles.total}>
        <Text numberOfLines={1} style={styles.totalLabel}>{numbers.label}</Text>
        <Text numberOfLines={1} adjustsFontSizeToFit style={styles.totalValue}>{shortNumber(numbers.value)}<Text style={styles.totalUnit}>{` ${numbers.unit}`}</Text></Text>
      </View>
      {numbers.climb.length === 0 ? null : <Segments small label="累積或每月" items={VIEWS} value={byMonth ? 'month' : 'climb'} onChange={(value) => onChange(value === 'month')} />}
    </View>
    {numbers.climb.length === 0 ? <Text style={styles.empty}>{who === 'me' ? '答完今天的題目，\n這裡就開始累積。' : '還沒有人答題。'}</Text>
      : byMonth ? <MonthChart months={numbers.months} unit={numbers.unit} /> : <ClimbChart climb={numbers.climb} today={view.today} unit={numbers.unit} />}
  </View>;
});

const GROUP_LEGEND = '每格：小組那天一共幾分';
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
    <View style={styles.weeks}>
    <View style={styles.week}>{WEEK.map((name) => <Text key={name} style={styles.weekday}>{name}</Text>)}</View>
    {weeks.map((week, index) => <View key={index} style={styles.week}>{week.map((cell, column) => cell === null ? <View key={column} style={styles.blank} /> :
      <Pressable key={cell.date} disabled={!cell.canOpen} accessibilityRole={cell.canOpen ? 'button' : 'text'} accessibilityLabel={cell.label} onPress={() => onOpenDay(cell.date)}
        style={[styles.cell, cell.state === 'done' ? styles.done : cell.state === 'open' ? styles.open : styles.idle]}>
        {cell.date === today ? <View pointerEvents="none" style={styles.today} /> : null}
        <Text style={styles.day}>{cell.day}</Text>
        {cell.mark === 'check' ? <MaterialCommunityIcons name="check" size={16} color={theme.colors.ink} /> : cell.mark ? <Text numberOfLines={1} style={styles.mark}>{cell.mark}</Text> : <View style={styles.noMark} />}
      </Pressable>)}</View>)}
    </View>
    {failed || who === 'group' ? <Text style={styles.legend}>{failed ? '這個月沒有讀到，請檢查網路。' : GROUP_LEGEND}</Text> : who === 'church' ? null : <View style={styles.keys}><View style={styles.keyDone} /><Text style={[styles.legend, styles.keyText]}>答了，寫幾分</Text><View style={styles.keyOpen} /><Text style={[styles.legend, styles.keyText]}>還沒答</Text></View>}
  </View>;
});

const Grown = memo(function Grown({ view, who, onExport }: { view: QuizPointsMonth; who: BoardWho; onExport: () => void }) {
  const mine = useMemo(() => fruitSizes(view.trend.mine), [view.trend.mine]), ours = useMemo(() => fruitSizes(view.trend.group, 40), [view.trend.group]);
  // The group's own kind of tree on all three; an older server sends none, and its order was drawn by lot too.
  const kind = view.forest.mine === null ? undefined : view.forest.kinds[view.forest.mine] ?? view.forest.mine;
  const title = who === 'me' ? '我的枝子' : who === 'group' ? `${view.group?.replace(/小組$/, '')}的樹` : '全教會的森林';
  return <View style={styles.card}>
    <View style={styles.row}>
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      {who === 'me' ? <Pressable accessibilityRole="button" accessibilityLabel="匯出讀經卡" hitSlop={8} onPress={onExport} style={styles.link}><Text style={styles.linkText}>匯出讀經卡 ›</Text></Pressable> : <Text style={styles.legend}>{view.today.slice(0, 4)}</Text>}
    </View>
    {who === 'me' ? <BranchArt daysRead={view.leaves.mine} scores={mine} kind={kind} place={view.leaves.place} /> : <View style={styles.art}>{ who === 'group' ? <TreeArt name={view.group ?? ''} points={view.groupPoints ?? 0} daysRead={view.leaves.group} myDays={view.leaves.mine} scores={ours} myScores={mine} places={view.leaves.places} place={view.leaves.place} kind={kind} />
      : <ForestArt points={view.forest.points} mine={view.forest.mine} kinds={view.forest.kinds} name={view.group} />}</View>}
  </View>;
});

const Step = ({ label, icon, disabled = false, onPress }: { label: string; icon: 'chevron-left' | 'chevron-right'; disabled?: boolean; onPress: () => void }) =>
  <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} hitSlop={6} style={[styles.step, disabled && styles.stepOff]}><View style={styles.arrow}><MaterialCommunityIcons name={icon} size={18} color={theme.colors.primaryText} /></View></Pressable>;

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: theme.colors.background },
  page: { paddingHorizontal: 12, paddingTop: theme.spacing.sm, paddingBottom: theme.spacing.lg, gap: theme.spacing.sm },
  note: { color: theme.colors.muted, fontSize: 16, textAlign: 'center', padding: theme.spacing.lg },
  retry: { alignSelf: 'center', minHeight: 48, justifyContent: 'center', paddingHorizontal: theme.spacing.xl, borderRadius: theme.radius.button, backgroundColor: theme.colors.primaryFill },
  retryText: { color: theme.colors.white, fontSize: 16, fontWeight: '800' },
  card: { backgroundColor: theme.colors.surface, borderRadius: 14, paddingVertical: 8, paddingHorizontal: 12, gap: 4 }, thanked: { borderWidth: 1.6, paddingVertical: 6.4, paddingHorizontal: 10.4 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.sm },
  scoreRow: { flexWrap: 'wrap' }, // at the largest text 累積 | 每月 goes under the total
  total: { flexGrow: 1, flexShrink: 1, flexDirection: 'row', alignItems: 'baseline', gap: 7 }, totalLabel: { flexShrink: 0, color: theme.colors.ink, fontSize: 15, fontWeight: '700' },
  totalValue: { flexShrink: 1, color: theme.colors.primaryText, fontSize: 34, lineHeight: 38, fontWeight: '800' }, totalUnit: { fontSize: 16 },
  empty: { color: theme.colors.muted, fontSize: 16, lineHeight: 25, textAlign: 'center', paddingTop: 14, paddingBottom: 32 },
  title: { flexShrink: 1, color: theme.colors.primaryText, fontSize: 18, fontWeight: '800' }, link: { minHeight: 32, justifyContent: 'center' }, linkText: { color: theme.colors.primaryText, fontSize: 15, fontWeight: '800' },
  steps: { flexDirection: 'row', gap: theme.spacing.sm }, step: { width: 38, height: 34, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }, arrow: { marginTop: 9 }, stepOff: { opacity: 0.35 },
  weeks: { gap: 4, marginTop: 3 }, week: { flexDirection: 'row', gap: 4 }, weekday: { flex: 1, textAlign: 'center', color: theme.colors.muted, fontSize: 12 }, blank: { flex: 1 },
  cell: { flex: 1, height: roomFor(38), borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 1.6, borderColor: 'transparent' },
  done: { backgroundColor: theme.colors.primarySoft }, open: { backgroundColor: theme.colors.surface, borderColor: theme.colors.borderStrong }, idle: { backgroundColor: theme.colors.surfaceMuted }, today: { position: 'absolute', top: -4, right: -4, bottom: -4, left: -4, borderRadius: 12, borderColor: theme.colors.ink, borderWidth: 2.5 },
  day: { color: theme.colors.muted, fontSize: 10, lineHeight: 12 }, mark: { color: theme.colors.ink, fontSize: 15, lineHeight: 19, fontWeight: '800' }, noMark: { height: roomFor(19) },
  legend: { color: theme.colors.muted, fontSize: 13, lineHeight: 21, paddingTop: 3, paddingBottom: 2 }, keyText: { paddingTop: 0, paddingBottom: 0 },
  art: { marginTop: 4 },
  keys: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingTop: 3 }, keyDone: { width: 13, height: 13, borderRadius: 4, backgroundColor: theme.colors.primarySoft }, keyOpen: { width: 13, height: 13, borderRadius: 4, marginLeft: 9, borderWidth: 1.4, borderColor: theme.colors.borderStrong },
});
