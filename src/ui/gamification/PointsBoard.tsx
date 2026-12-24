import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { QuizPointsMonth } from '../../domain/quiz';
import type { QuizClient } from '../../services/quizClient';
import { subscribeAppActive } from '../../services/appVisibility';
import { theme } from '../Theme';
import { boardCells, boardLine, churchBars, latestFullDay, shiftBoardMonth, type BoardSide } from './pointsBoardModel';

/**
 * 積分 in one screen (光佑 2026-12-24: 「更 compact, 更 friendly, 更美觀」): me and my small group, the month, the
 * church's head count, and 好友. 答題 and 讀經 are the same page. A green day is done, whenever it was done; a white one
 * is not, and tapping it goes there. No rank, no names.
 */
export interface PointsBoardProps {
  client: Pick<QuizClient, 'getPoints'> | null;
  today: string;
  active: boolean;
  /** Goes up when a form just answered was looked for (useDayQuiz): read again. */
  checked?: number;
  onOpenQuiz: (date: string) => void;
  onOpenReading: (date: string) => void;
  onFriends: () => void;
}

const NOTHING: Record<string, QuizPointsMonth> = {};

export function PointsBoard({ client, today, active, checked = 0, onOpenQuiz, onOpenReading, onFriends }: PointsBoardProps) {
  const [side, setSide] = useState<BoardSide>('quiz');
  const [month, setMonth] = useState(today.slice(0, 7));
  const [kept, setKept] = useState<{ client: PointsBoardProps['client']; months: Record<string, QuizPointsMonth> }>({ client, months: {} });
  // The next member who signs in never sees the last one's.
  const views = kept.client === client ? kept.months : NOTHING;
  const [failed, setFailed] = useState(false);
  const read = useCallback(() => {
    if (!client) return () => undefined;
    let current = true;
    client.getPoints(month).then((view) => { if (current) { setKept((seen) => ({ client, months: { ...(seen.client === client ? seen.months : NOTHING), [month]: view } })); setFailed(false); } }, () => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [client, month]);
  useEffect(() => {
    if (!active) return;
    let stop = read();
    const unsubscribe = subscribeAppActive(() => { stop(); stop = read(); });
    return () => { stop(); unsubscribe(); };
  }, [active, read, checked]);
  const view = views[month];
  const latest = views[today.slice(0, 7)] ?? view;
  if (!latest) return <View style={styles.page}><Text style={styles.note}>{failed ? '沒有讀到積分，請檢查網路。' : '正在載入積分…'}</Text>
    {failed ? <Pressable accessibilityRole="button" onPress={read} style={styles.retry}><Text style={styles.retryText}>再試一次</Text></Pressable> : null}</View>;
  const quiz = side === 'quiz';
  const mine = quiz ? latest.myPoints : latest.reading.myPoints, group = quiz ? latest.groupPoints : latest.reading.groupPoints;
  const day = latestFullDay(latest), bars = churchBars(latest);
  return <ScrollView style={styles.scroll} contentContainerStyle={styles.page}>
    <View accessibilityRole="tablist" style={styles.switch}>{([['quiz', '答題'], ['reading', '讀經']] as const).map(([key, label]) =>
      <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: side === key }} accessibilityLabel={`${label}積分`} onPress={() => setSide(key)} style={[styles.side, side === key && styles.sideOn]}>
        <Text style={[styles.sideText, side === key && styles.sideTextOn]}>{label}</Text></Pressable>)}</View>
    <View style={styles.hero}>
      <View style={styles.scores}>
        <Score label="我" value={mine} />
        {latest.group && group !== null ? <><View style={styles.heroRule} /><Score label={latest.group} value={group} /></> : null}
      </View>
      <Text style={styles.heroLine}>{boardLine(latest, side)}</Text>
    </View>
    <View style={styles.card}>
      <View style={styles.row}>
        <Text accessibilityRole="header" style={styles.month}>{`${Number(month.slice(5))} 月`}</Text>
        <View style={styles.steps}>
          <Step label="上個月" icon="chevron-left" onPress={() => setMonth(shiftBoardMonth(month, -1))} />
          <Step label="下個月" icon="chevron-right" disabled={month >= today.slice(0, 7)} onPress={() => setMonth(shiftBoardMonth(month, 1))} />
        </View>
      </View>
      <View style={styles.week}>{['日', '一', '二', '三', '四', '五', '六'].map((name) => <Text key={name} style={styles.weekday}>{name}</Text>)}</View>
      {boardCells(month, today, side, view).map((week, index) => <View key={index} style={styles.week}>{week.map((cell, column) => cell === null ? <View key={column} style={styles.blank} /> :
        <Pressable key={cell.date} disabled={!cell.canOpen} accessibilityRole="button" accessibilityLabel={cell.label} onPress={() => (quiz ? onOpenQuiz : onOpenReading)(cell.date)}
          style={[styles.cell, cell.state === 'done' ? styles.done : cell.state === 'open' ? styles.open : styles.idle, cell.date === today && styles.today]}>
          <Text style={cell.state === 'done' ? styles.smallDay : [styles.day, cell.state === 'idle' && styles.idleDay]}>{cell.day}</Text>
          {cell.state === 'done' ? cell.mark === 'leaf' || cell.mark === 'check' ? <MaterialCommunityIcons name={cell.mark} size={15} color={cell.mark === 'leaf' ? theme.colors.goldOnPrimary : theme.colors.white} /> : <Text style={styles.mark}>{cell.mark}</Text> : null}
        </Pressable>)}</View>)}
      <Text style={styles.legend}>{quiz ? '綠色是答過，數字是幾分。白色還沒答，點一下就去答。' : '綠色是讀完，葉子是也讀了靈修。'}</Text>
      {failed && !view ? <Text style={styles.legend}>這個月沒有讀到，請檢查網路。</Text> : null}
    </View>
    {day ? <View style={[styles.card, styles.row]} accessible accessibilityLabel={`全教會一起答題，${day.label} ${day.people} 人`}>
      <View><Text style={styles.churchLabel}>全教會一起答題</Text><Text style={styles.church}>{day.people}<Text style={styles.unit}>{` 人・${day.label}`}</Text></Text></View>
      <View style={styles.bars}>{bars.map((bar) => <View key={bar.date} style={[styles.bar, { height: 6 + bar.share * 34, opacity: bar.date === today ? 0.45 : 1 }]} />)}</View>
    </View> : null}
    <Pressable accessibilityRole="button" accessibilityLabel="好友" onPress={onFriends} style={[styles.card, styles.row, styles.friends]}>
      <View style={styles.friendsName}><MaterialCommunityIcons name="account-multiple-outline" size={22} color={theme.colors.primary} /><Text style={styles.friendsText}>好友</Text></View>
      <MaterialCommunityIcons name="chevron-right" size={22} color={theme.colors.primary} />
    </Pressable>
  </ScrollView>;
}

const Score = ({ label, value }: { label: string; value: number }) => <View style={styles.score} accessible accessibilityLabel={`${label} ${value} 分`}>
  <Text numberOfLines={1} style={styles.scoreLabel}>{label}</Text><Text numberOfLines={1} adjustsFontSizeToFit style={styles.scoreValue}>{value}<Text style={styles.scoreUnit}> 分</Text></Text></View>;
const Step = ({ label, icon, disabled = false, onPress }: { label: string; icon: 'chevron-left' | 'chevron-right'; disabled?: boolean; onPress: () => void }) =>
  <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} hitSlop={6} style={[styles.step, disabled && styles.stepOff]}><MaterialCommunityIcons name={icon} size={24} color={theme.colors.primary} /></Pressable>;

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: theme.colors.background },
  page: { paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.md, gap: theme.spacing.sm },
  note: { color: theme.colors.muted, fontSize: 16, textAlign: 'center', padding: theme.spacing.lg },
  retry: { alignSelf: 'center', minHeight: 48, justifyContent: 'center', paddingHorizontal: theme.spacing.xl, borderRadius: theme.radius.button, backgroundColor: theme.colors.primary },
  retryText: { color: theme.colors.white, fontSize: 16, fontWeight: '800' },
  switch: { flexDirection: 'row', backgroundColor: theme.colors.surface, borderRadius: theme.radius.card, borderWidth: 1, borderColor: theme.colors.border, padding: 3 },
  side: { flex: 1, minHeight: theme.control.tap, borderRadius: 11, alignItems: 'center', justifyContent: 'center' }, sideOn: { backgroundColor: theme.colors.primary },
  sideText: { color: theme.colors.muted, fontSize: 16, fontWeight: '800' }, sideTextOn: { color: theme.colors.white },
  hero: { backgroundColor: theme.colors.primary, borderRadius: theme.radius.card, paddingVertical: theme.spacing.md, paddingHorizontal: theme.spacing.xl, gap: theme.spacing.sm },
  scores: { flexDirection: 'row', gap: theme.spacing.lg }, score: { flex: 1 }, heroRule: { width: 1, backgroundColor: theme.colors.white, opacity: 0.35 },
  scoreLabel: { color: theme.colors.white, fontSize: 14, opacity: 0.9 }, scoreValue: { color: theme.colors.white, fontSize: 36, lineHeight: 42, fontWeight: '800' }, scoreUnit: { fontSize: 15, fontWeight: '600' },
  heroLine: { color: theme.colors.white, fontSize: 14, lineHeight: 20 },
  card: { backgroundColor: theme.colors.surface, borderRadius: theme.radius.card, paddingVertical: theme.spacing.sm, paddingHorizontal: theme.spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  month: { color: theme.colors.primary, fontSize: 18, fontWeight: '800' }, steps: { flexDirection: 'row', gap: theme.spacing.sm }, step: { width: 48, height: 36, alignItems: 'center', justifyContent: 'center' }, stepOff: { opacity: 0.3 },
  week: { flexDirection: 'row', gap: 4, marginBottom: 4 }, weekday: { flex: 1, textAlign: 'center', color: theme.colors.muted, fontSize: 12 }, blank: { flex: 1 },
  cell: { flex: 1, height: 44, borderRadius: 11, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'transparent' },
  done: { backgroundColor: theme.colors.primary }, open: { backgroundColor: theme.colors.white, borderColor: theme.colors.border }, idle: { backgroundColor: theme.colors.surfaceMuted }, today: { borderColor: theme.colors.ink },
  smallDay: { color: theme.colors.white, fontSize: 12, lineHeight: 14, opacity: 0.9 }, day: { color: theme.colors.ink, fontSize: 14, fontWeight: '700' }, idleDay: { color: theme.colors.muted, fontWeight: '400' }, mark: { color: theme.colors.white, fontSize: 16, lineHeight: 18, fontWeight: '800' },
  legend: { color: theme.colors.muted, fontSize: 13, lineHeight: 18, paddingTop: 2 },
  churchLabel: { color: theme.colors.muted, fontSize: 14 }, church: { color: theme.colors.primary, fontSize: 26, lineHeight: 32, fontWeight: '800' }, unit: { fontSize: 14, fontWeight: '600' },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 5, height: 40 }, bar: { width: 12, borderRadius: 4, backgroundColor: theme.colors.primary },
  friends: { minHeight: 48 }, friendsName: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }, friendsText: { color: theme.colors.ink, fontSize: 16, fontWeight: '800' },
});
