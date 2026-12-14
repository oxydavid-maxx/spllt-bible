import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';
import type { GroupAnsweringView } from '../../domain/quiz';
import type { Congregation } from '../../services/devotionClient';
import type { QuizClient } from '../../services/quizClient';
import { SideSwitch } from '../congregation/SideSwitch';
import { theme } from '../Theme';
import { Chevron, groupCardStyles } from './GroupReadingCard';
import { ANSWER_SIDE_NAME, TREND_BOX, answerSides, answerTitle, answerTrend, answersLine, dotReadout, nearestDot, tileValue, type AnswerSide } from './groupAnswerModel';
import { monthName } from './groupReadingModel';

/**
 * 一起答題 on the 積分 page (光佑 2026-12-13), in the reading card's place for a member with 答題: how many answered
 * today and yesterday, the month's one running number, and a line of each day's number. No group size, no rate, no
 * rank, no names: a small-group leader is not meant to see who answered. The card, the tiles, the switch and the
 * month row are the reading card's own (groupCardStyles); the line is drawn like the 積分 chart's.
 */
export interface GroupAnswerCardProps {
  view: GroupAnsweringView;
  /** The sides the switch offers; one side means no switch. */
  sides: readonly AnswerSide[];
  onView: (side: AnswerSide) => void;
  /** The side just tapped while its numbers are on the way: the switch shows it at once and the numbers fade. */
  pendingSide?: AnswerSide | null;
  failedSide?: AnswerSide | null;
  askedMonth?: string;
  failedMonth?: string | null;
  onPreviousMonth?: () => void;
  onNextMonth?: () => void;
}

export const ANSWERING_UNREAD_TEXT = '沒有讀到一起答題的人數，請再按一次。';

const shiftDate = (date: string, days: number) => { const value = new Date(`${date}T12:00:00Z`); value.setUTCDate(value.getUTCDate() + days); return value.toISOString().slice(0, 10); };

function Tile({ label, date, readers }: { label: string; date: string; readers: number | null }) {
  const value = tileValue(date, readers);
  return <View style={groupCardStyles.countBox} accessible accessibilityLabel={`${label} ${value.number ?? ''}${value.text.trim()}`}>
    <Text style={groupCardStyles.countLabel}>{label}</Text>
    {value.number === null ? <Text style={groupCardStyles.countFew}>{value.text}</Text>
      : <Text style={groupCardStyles.countLine}><Text style={groupCardStyles.countNumber}>{value.number}</Text>{value.text}</Text>}
  </View>;
}

export function GroupAnswerCard({ view, sides, onView, pendingSide, failedSide, askedMonth, failedMonth, onPreviousMonth, onNextMonth }: GroupAnswerCardProps) {
  const sideWaiting = pendingSide != null && pendingSide !== view.scope;
  const waiting = sideWaiting || (askedMonth != null && askedMonth !== view.month);
  const title = answerTitle(view);
  const line = answersLine(view);
  const trend = answerTrend(view);
  const [plotWidth, setPlotWidth] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const pickedDot = trend.dots.find((dot) => dot.date === picked) ?? null;
  return <View style={groupCardStyles.card} accessibilityLabel={title}>
    <View style={groupCardStyles.titleRow}>
      <Text accessibilityRole="header" style={groupCardStyles.title}>{title}</Text>
      {sides.length > 1 ? <SideSwitch labels={ANSWER_SIDE_NAME} order={sides} selected={sideWaiting ? pendingSide! : view.scope} onSelect={onView} /> : null}
    </View>
    <View style={[groupCardStyles.body, waiting && groupCardStyles.bodyWaiting]} accessibilityState={{ busy: waiting }}>
      {failedMonth && failedMonth !== view.month ? <Text accessibilityRole="alert" style={groupCardStyles.failed}>{`沒有讀到${monthName(failedMonth)}的人數，請再按一次。`}</Text> : null}
      {failedSide && failedSide !== view.scope ? <Text accessibilityRole="alert" style={groupCardStyles.failed}>{`沒有讀到${ANSWER_SIDE_NAME[failedSide]}的人數，請再按一次。`}</Text> : null}
      <View style={groupCardStyles.counts}>
        <Tile label="今天 (還在進行)" date={view.today} readers={view.todayReaders} />
        <Tile label="昨天" date={shiftDate(view.today, -1)} readers={view.yesterdayReaders} />
      </View>
      <Text style={groupCardStyles.summary}>{line.lead}<Text style={groupCardStyles.bold}>{line.reads}</Text>{line.tail}</Text>
      <View style={groupCardStyles.monthRow}>
        <Text accessibilityRole="header" style={[groupCardStyles.caption, groupCardStyles.monthCaption]}>每天答題的人數</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="上個月" accessibilityState={{ disabled: !onPreviousMonth }} disabled={!onPreviousMonth} onPress={onPreviousMonth} style={[groupCardStyles.monthStep, !onPreviousMonth && groupCardStyles.disabled]}><Chevron direction="left" /></Pressable>
        <Text style={groupCardStyles.monthLabel}>{monthName(askedMonth ?? view.month)}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="下個月" accessibilityState={{ disabled: !onNextMonth }} disabled={!onNextMonth} onPress={onNextMonth} style={[groupCardStyles.monthStep, !onNextMonth && groupCardStyles.disabled]}><Chevron direction="right" /></Pressable>
      </View>
      {trend.dots.length === 0 ? <Text style={groupCardStyles.caption}>這個月還沒有可以顯示的人數</Text> : <Pressable
        accessibilityRole="adjustable"
        accessibilityLabel="每天答題的人數走勢"
        accessibilityHint="點選走勢讀取那一天的人數"
        accessibilityValue={{ text: pickedDot ? dotReadout(pickedDot) : `${trend.dots.length} 天有人數` }}
        onLayout={(event) => setPlotWidth(event.nativeEvent.layout.width)}
        onPress={(event) => {
          if (plotWidth <= 0) return;
          const dot = nearestDot(trend.dots, event.nativeEvent.locationX / plotWidth * TREND_BOX.width);
          setPicked(dot && dot.date !== picked ? dot.date : null);
        }}
        style={styles.plot}
      >
        <Svg viewBox={`0 0 ${TREND_BOX.width} ${TREND_BOX.height}`} width="100%" height="100%" pointerEvents="none" accessible={false}>
          <Line x1={TREND_BOX.left} y1={TREND_BOX.bottom} x2={326} y2={TREND_BOX.bottom} stroke={theme.colors.borderStrong} strokeWidth={1} />
          <Line x1={TREND_BOX.left} y1={TREND_BOX.top} x2={326} y2={TREND_BOX.top} stroke={theme.colors.border} strokeWidth={1} strokeDasharray="3 3" />
          <SvgText x={18} y={TREND_BOX.bottom + 4} fontSize={11} fill={theme.colors.muted} textAnchor="end">0</SvgText>
          <SvgText x={18} y={TREND_BOX.top + 4} fontSize={11} fill={theme.colors.muted} textAnchor="end">{String(trend.top)}</SvgText>
          {trend.lines.map((points) => <Polyline key={points} points={points} fill="none" stroke={theme.colors.primary} strokeWidth={2.5} strokeLinejoin="round" />)}
          {trend.dots.map((dot) => <Circle key={dot.date} cx={dot.x} cy={dot.y} r={dot.today || dot.date === picked ? 5 : 3} fill={dot.today || dot.date === picked ? theme.colors.primaryDeep : theme.colors.primary} />)}
          <SvgText x={TREND_BOX.left} y={TREND_BOX.height - 6} fontSize={11} fill={theme.colors.muted}>{trend.firstLabel}</SvgText>
          <SvgText x={326} y={TREND_BOX.height - 6} fontSize={11} fill={theme.colors.muted} textAnchor="end">{trend.lastLabel}</SvgText>
        </Svg>
      </Pressable>}
      <Text accessibilityLiveRegion="polite" style={groupCardStyles.legendText}>{pickedDot ? dotReadout(pickedDot) : '週日沒有題目，不畫點；人數先不顯示的日子，線會斷開'}</Text>
    </View>
  </View>;
}

/**
 * The card with its own reads: one request on the first load (my own side; no small group since 2026-12-14), then one per side or month tapped, each kept so the next tap shows at once (光佑 20261128「按鈕反應很慢」).
 * Above the card, one line says my small group; it is changed on 我的帳戶 and nowhere else.
 * A first read that fails says so in the card's place with 「再試一次」; numbers already shown stay through a later failure.
 */
export function GroupAnswerSection({ client, own, today, firstMonth, active, refreshKey }: {
  client: QuizClient | null;
  own: Congregation | null;
  today: string;
  /** The earliest month ‹ can reach. */
  firstMonth: string;
  /** The 積分 page is in front and its own numbers are in: only then is anything read. */
  active: boolean;
  /** Changes when the page reads everything again (a return to the app, a completed reading). */
  refreshKey: unknown;
}) {
  const [view, setView] = useState<GroupAnsweringView | null>(null);
  const [side, setSide] = useState<AnswerSide | null>(null);
  const [month, setMonth] = useState(() => today.slice(0, 7));
  const [pendingSide, setPendingSide] = useState<AnswerSide | null>(null);
  const [failedSide, setFailedSide] = useState<AnswerSide | null>(null);
  const [monthFrom, setMonthFrom] = useState<string | null>(null);
  const [failedMonth, setFailedMonth] = useState<string | null>(null);
  const [taps, setTaps] = useState(0);
  // The first read failed and nothing is on screen: said in the card's place, with a button that reads again.
  const [unread, setUnread] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const cache = useRef(new Map<string, GroupAnsweringView>());
  const monthFromRef = useRef(monthFrom); monthFromRef.current = monthFrom;
  const shown = useRef(false); shown.current = view !== null;
  // Each visit starts on this month and on my own side again.
  useEffect(() => { if (active) { setSide(null); setMonth(today.slice(0, 7)); setFailedSide(null); setFailedMonth(null); } }, [active, today]);
  useEffect(() => { cache.current.clear(); setView(null); setUnread(false); setRetrying(false); }, [client]);
  useEffect(() => {
    if (!client || !active) return;
    let current = true;
    // My own side asked for by name, so an older server (whose auto was the small group) answers the same.
    const asked = side ?? own ?? 'auto';
    const key = `${month}:${asked}`;
    const kept = cache.current.get(key);
    if (kept) { setView(kept); setPendingSide(null); setMonthFrom(null); }
    void client.getGroupAnswering(month, asked).then((value) => {
      if (!current) return;
      cache.current.set(key, value); cache.current.set(`${month}:${value.scope}`, value);
      setView(value); setPendingSide(null); setMonthFrom(null); setFailedSide(null); setUnread(false); setRetrying(false);
    }).catch(() => {
      if (!current) return;
      setPendingSide(null); setRetrying(false);
      if (!shown.current) { setUnread(true); return; }
      // A month that could not be read goes back to the month on screen and says so; otherwise it is the side.
      const from = monthFromRef.current;
      setMonthFrom(null);
      if (from !== null && from !== month) { setFailedMonth(month); setMonth(from); return; }
      if (side) setFailedSide(side);
    });
    return () => { current = false; };
  }, [client, active, month, side, own, taps, refreshKey]);
  if (!view) return unread ? <View style={groupCardStyles.card} accessibilityLabel="一起答題">
    <Text accessibilityRole="header" style={groupCardStyles.title}>一起答題</Text>
    <Text accessibilityRole="alert" style={groupCardStyles.failed}>{ANSWERING_UNREAD_TEXT}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="再試一次" accessibilityState={{ disabled: retrying, busy: retrying }} disabled={retrying} onPress={() => { setRetrying(true); setTaps((count) => count + 1); }} style={[styles.retry, retrying && groupCardStyles.disabled]}>
      <Text style={styles.retryText}>{retrying ? '讀取中…' : '再試一次'}</Text>
    </Pressable>
  </View> : null;
  const step = (delta: number) => {
    const [year, value] = month.split('-').map(Number);
    setFailedMonth(null); setMonthFrom((from) => from ?? month);
    setMonth(new Date(Date.UTC(year, value - 1 + delta, 1, 12)).toISOString().slice(0, 7));
  };
  return <>
    {view.myGroup ? <Text accessibilityLabel={`我的小組 ${view.myGroup}`} style={styles.mine}>{'我的小組 '}<Text style={styles.mineName}>{view.myGroup}</Text></Text> : null}
    <GroupAnswerCard
      view={view}
      sides={answerSides(own, view.myGroup !== null)}
      onView={(next) => { setFailedSide(null); setFailedMonth(null); setPendingSide(next); setSide(next); setTaps((count) => count + 1); }}
      pendingSide={pendingSide}
      failedSide={failedSide}
      askedMonth={monthFrom !== null ? month : undefined}
      failedMonth={failedMonth}
      onPreviousMonth={month > firstMonth ? () => step(-1) : undefined}
      onNextMonth={month < today.slice(0, 7) ? () => step(1) : undefined}
    />
  </>;
}

const styles = StyleSheet.create({
  plot: { width: '100%', aspectRatio: TREND_BOX.width / TREND_BOX.height },
  // The same line as 「我在青年聚會 (不是主堂)」 above it on the page, without a button: shown here, changed on 我的帳戶.
  mine: { paddingHorizontal: theme.spacing.xxs, color: theme.colors.muted, fontSize: theme.type.label.size, lineHeight: theme.type.label.line, fontWeight: '600' },
  mineName: { color: theme.colors.ink, fontWeight: '800' },
  retry: { minHeight: theme.control.tap, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.button, backgroundColor: theme.colors.primary },
  retryText: { color: theme.colors.white, fontSize: theme.type.body.size, fontWeight: '800' },
});
