import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { PanelModal } from './PanelModal';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { createApiClient, type ReadingDaySnapshot } from '../services/apiClient';
import { getAuthSnapshot, useAuthSnapshot } from '../services/authSession';
import { runtimeConfig } from '../config/runtime';
import type { CompletionRecord } from '../domain/completion';
import { taipeiDate } from '../domain/gamificationV1';
import { formatReferenceListZhTw } from '../domain/scriptureReference';
import { forgetReadingDays, readReadingDays } from '../services/readingDaysRead';
import { useReaderRetrySignal } from './readerRetrySignal';
import { getReadingPlan, getReadingPlanMonths, useReadingSession, replaceReadingDaysRange } from './readingSession';
import { formatReadingDateLabel, formatReadingDateWithWeekday } from './ReadingDateNavigator';
import { SheetBackdrop } from './SheetBackdrop';
import { createSheetDrag, SHEET_CLOSE_MS } from './sheet/sheetDrag';
import { theme } from './Theme';
import { roomFor } from './textSize';

interface Props {
  visible: boolean;
  onClose: () => void;
  /** `left`: chosen from 還沒做的, so the reader can offer the way back to it. */
  onSelectDate: (date: string, left: boolean) => void;
  /** Opens on 還沒做的. */
  startLeft?: boolean;
  /** 答題 (光佑 2026-12-24): each open day's score, or that it is still to do. No button of its own: the row goes to that day. */
  quizDays?: Readonly<Record<string, { status: 'none' | 'open' | 'answered'; score: number | null }>>;
  /** The day this member joined: earlier days are nobody's missed days. */
  since?: string;
}

/** This year's plan, and in December January's too: the whole of the next year would be a very long list (光佑 2026-12-24). */
export const planMonthShown = (today: string) => (month: string): boolean =>
  month.slice(0, 4) === today.slice(0, 4) || (today.slice(5, 7) === '12' && month === `${Number(today.slice(0, 4)) + 1}-01`);

/** Both entry points mount this same sheet only while open: no idle reads or polling. */
export function ReadingPlanSheet({ visible, ...props }: Props) {
  return visible ? <OpenReadingPlanSheet {...props} /> : null;
}

function OpenReadingPlanSheet({ onClose, onSelectDate, quizDays, since = '', startLeft = false }: Omit<Props, 'visible'>) {
  const auth = useAuthSnapshot();
  const session = auth.status === 'signed-in' ? auth.session : null;
  const ownerKey = JSON.stringify([session?.memberId, session?.sessionToken, auth.epoch]);
  useReadingSession();
  const months = getReadingPlanMonths().filter(planMonthShown(taipeiDate()));
  const monthsKey = months.join('|');
  const [sourcePlan] = useState(getReadingPlan);
  const [plan, setPlan] = useState(sourcePlan);
  const refreshSignal = useReaderRetrySignal(true);
  useEffect(() => () => { if (session) forgetReadingDays(session); }, [ownerKey]);
  const [completion, setCompletion] = useState<{ owner: string; remote: Map<string, ReadingDaySnapshot>; local: Map<string, CompletionRecord>; loading: boolean; offline: boolean }>(
    () => ({ owner: ownerKey, remote: new Map(), local: new Map(), loading: Boolean(session), offline: false }),
  );
  const today = taipeiDate();
  // On a rest day, land at the next reading; outside the plan, land at its nearest end.
  const targetDate = plan.dates.find(date => date >= today) ?? plan.dates[plan.dates.length - 1];
  const scroll = useRef<ScrollView>(null);
  const targetY = useRef<number | null>(null);
  const contentHeight = useRef(0);
  const modalShown = useRef(false);
  const { height: windowHeight } = useWindowDimensions();
  const [translateY] = useState(() => new Animated.Value(0));
  const sheetHeight = useRef(0);
  const closing = useRef(false);
  const running = useRef<Animated.CompositeAnimation | null>(null);
  const closeCallback = useRef(onClose);
  closeCallback.current = onClose;
  const dismiss = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    running.current?.stop();
    const animation = Animated.timing(translateY, {
      toValue: sheetHeight.current || windowHeight, duration: SHEET_CLOSE_MS,
      easing: Easing.in(Easing.quad), useNativeDriver: true,
    });
    running.current = animation;
    animation.start(({ finished }) => {
      if (running.current === animation) running.current = null;
      if (finished) closeCallback.current();
    });
  }, [translateY, windowHeight]);
  const pan = useMemo(() => createSheetDrag({
    translateY, close: dismiss, running,
    height: () => sheetHeight.current || windowHeight,
    canDrag: () => modalShown.current && !closing.current,
  }), [dismiss, translateY, windowHeight]);
  useEffect(() => () => { running.current?.stop(); running.current = null; }, []);
  const viewportHeight = useRef(0);
  const positioned = useRef(false);
  const scrollToToday = () => {
    if (positioned.current || !modalShown.current || viewportHeight.current <= 0 || targetY.current === null || contentHeight.current <= targetY.current || !scroll.current) return;
    // Keep a few previous days above today, as in the approved mock, using the measured viewport.
    scroll.current.scrollTo({ y: Math.max(0, targetY.current - viewportHeight.current * 0.4), animated: false });
    positioned.current = true;
  };

  useEffect(() => {
    let active = true;
    const owns = () => {
      const current = getAuthSnapshot();
      return active && current.epoch === auth.epoch && current.session?.memberId === session?.memberId && current.session?.sessionToken === session?.sessionToken;
    };
    if (!session) return () => { active = false; };
    const client = createApiClient({
      baseUrl: runtimeConfig({ QINGMU_API_BASE_URL: process.env.EXPO_PUBLIC_QINGMU_API_BASE_URL }).apiBaseUrl,
      token: session.sessionToken, memberId: session.memberId,
    });
    const local = new Map<string, CompletionRecord>();
    // Lazy native storage import keeps the closed sheet inert, including on the other tab.
    const loadLocal = import('../storage/mobileDatabase').then(({ openQingmuRepository }) => {
      if (!owns()) return;
      const repository = openQingmuRepository();
      const localPlan = getReadingPlan();
      for (const day of localPlan.days) {
        const record = repository.get({ memberId: session.memberId, planId: day.planId ?? localPlan.planId, taskDate: day.date });
        if (record) local.set(day.date, record);
      }
      if (owns()) setCompletion({ owner: ownerKey, remote: new Map(), local, loading: true, offline: false });
    }).catch(() => undefined);
    // The existing API caps a range at 62 days, so load each month once on opening.
    const loadRemote = Promise.all(months.map(async month => {
      const end = new Date(`${month}-01T12:00:00Z`);
      end.setUTCMonth(end.getUTCMonth() + 1, 0);
      try {
        const from = `${month}-01`, to = end.toISOString().slice(0, 10);
        const result = await readReadingDays(session, from, to, () => client.getReadingDays(from, to));
        if (result && owns()) replaceReadingDaysRange(from, to, result.days);
        return result;
      }
      catch { return null; }
    }));
    void Promise.all([loadLocal, loadRemote]).then(([, results]) => {
      if (!owns()) return;
      setPlan(getReadingPlan());
      const remote = new Map(results.flatMap(result => result?.days.map(day => [day.taskDate, day] as const) ?? []));
      setCompletion({ owner: ownerKey, remote, local, loading: false, offline: results.some(result => result === null) });
    });
    return () => { active = false; };
  }, [monthsKey, ownerKey, refreshSignal]);

  const visible = completion.owner === ownerKey ? completion : { remote: new Map<string, ReadingDaySnapshot>(), local: new Map<string, CompletionRecord>(), loading: Boolean(session), offline: false };
  const shown = planMonthShown(today);
  const days = plan.days.filter(day => shown(day.date.slice(0, 7))).map(day => {
    const remote = visible.remote.get(day.date);
    const local = visible.local.get(day.date);
    const useLocal = local && (!remote || local.syncStatus !== 'CONFIRMED' || local.revision > remote.revision);
    return { ...day, references: remote?.references ?? day.references, completed: (useLocal ? local.status : remote?.status ?? local?.status) === 'COMPLETED' };
  });
  // 還沒做的: every day up to today with something left, reading or 答題 (光佑 2026-12-24).
  const quizOn = quizDays !== undefined;
  const [onlyLeft, setOnlyLeft] = useState(startLeft);
  const leftOn = (day: { date: string; completed: boolean }) => day.date <= today && day.date >= since && (!day.completed || quizDays?.[day.date]?.status === 'open');
  const left = days.filter(leftOn);
  const listed = quizOn && onlyLeft ? left : days;
  const first = days[0]?.date;
  const last = days[days.length - 1]?.date;
  const summary = first && last ? `${formatReadingDateLabel(first)}–${formatReadingDateLabel(last)}，共 ${days.length} 天，已讀 ${days.filter(day => day.completed).length} 天` : '目前沒有讀經計畫';

  // The month stays in sight over its days: where each month's own line stands among the lines.
  const monthRows = listed.flatMap((day, index) => index === 0 || listed[index - 1].date.slice(0, 7) !== day.date.slice(0, 7) ? [index] : []).map((index, months) => index + months);
  return <PanelModal visible transparent animationType="slide" onShow={() => { modalShown.current = true; scrollToToday(); }} onRequestClose={dismiss}>
    <SafeAreaProvider><SheetBackdrop label="關閉整份讀經計畫" onPress={dismiss} style={styles.scrim}>
      <Animated.View testID="reading-plan-sheet" onLayout={event => { sheetHeight.current = event.nativeEvent.layout.height; }} style={[onlyLeft ? styles.wrapLeft : styles.sheetWrap, { transform: [{ translateY }] }]}>
        <SafeAreaView style={[styles.sheet, onlyLeft ? styles.sheetLeft : styles.fill]} edges={['bottom', 'left', 'right']} accessibilityViewIsModal>
          <View testID="reading-plan-drag-handle" {...pan.panHandlers}>
            <View style={styles.header}>
              <Text accessibilityRole="header" style={styles.title}>整份讀經計畫</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="關閉計畫" onPress={dismiss} style={styles.close}><Text style={styles.closeText}>關閉</Text></Pressable>
            </View>
          </View>
          <Text accessibilityLiveRegion="polite" style={styles.subtitle}>{summary}</Text>
          {visible.loading ? <Text style={styles.notice}>正在更新完成記錄…</Text> : visible.offline ? <Text style={styles.notice}>尚未連上更新，先顯示這支手機的完成記錄。</Text> : null}
          {quizOn ? <View accessibilityRole="tablist" style={styles.tabs}>{([[false, '全部'], [true, `還沒做的 (${left.length})`]] as const).map(([value, label]) =>
            <Pressable key={label} accessibilityRole="tab" hitSlop={8} accessibilityState={{ selected: onlyLeft === value }} onPress={() => setOnlyLeft(value)} style={[styles.tab, onlyLeft === value && styles.tabOn]}><Text style={[styles.tabText, onlyLeft === value && styles.tabTextOn]}>{label}</Text></Pressable>)}</View> : null}
          <ScrollView ref={scroll} stickyHeaderIndices={monthRows} style={[styles.list, onlyLeft ? styles.hug : styles.fill]} onLayout={event => { viewportHeight.current = event.nativeEvent.layout.height; scrollToToday(); }} onContentSizeChange={(_width, height) => { contentHeight.current = height; scrollToToday(); }}>
            {listed.length === 0 ? <Text style={styles.allDone}>都做完了。</Text> : listed.flatMap((day, index) => {
              const isToday = day.date === today;
              const passages = formatReferenceListZhTw(day.references);
              const month = day.date.slice(0, 7);
              const quiz = quizDays?.[day.date];
              const missing = !quizOn || !onlyLeft ? '' : !day.completed && quiz?.status === 'open' ? '都還沒' : !day.completed ? '還沒按完成' : '還沒答題';
              const spoken = `${day.date} ${passages}${isToday ? ' 今天' : ''}${day.completed ? ' 已完成' : ''}${quiz?.status === 'answered' ? ` 答題${quiz.score === null ? '答過了' : ` ${quiz.score} 分`}` : quiz ? ' 還沒答題' : ''}`;
              return [
                ...(index === 0 || listed[index - 1].date.slice(0, 7) !== month ? [<View key={month} style={styles.month}><Text accessibilityRole="header" style={styles.monthText}>{`${Number(month.slice(5))} 月`}</Text></View>] : []),
                <Pressable key={day.date} accessibilityRole="button" accessibilityLabel={spoken} onLayout={day.date === targetDate ? event => { targetY.current = event.nativeEvent.layout.y; scrollToToday(); } : undefined}
                  onPress={() => { if (!closing.current) { onClose(); onSelectDate(day.date, quizOn && onlyLeft); } }} style={[styles.row, isToday && styles.today]}>
                  <Text style={[styles.date, isToday && styles.todayText]}>{isToday ? formatReadingDateWithWeekday(day.date).replace(/^\S+/, '今天') : formatReadingDateWithWeekday(day.date)}</Text>
                  <Text style={[styles.passages, isToday && styles.todayText]}>{passages}{day.completed ? <Text style={styles.read}>{' ✓'}</Text> : null}</Text>
                  {missing ? <Text style={styles.missing}>{missing}</Text> : null}
                  {quiz ? <View style={[styles.score, quiz.status === 'answered' && styles.scoreDone]}><Text style={styles.scoreText}>{quiz.status !== 'answered' ? '' : quiz.score === null ? '✓' : quiz.score}</Text></View> : quizOn ? <View style={styles.noScore} /> : null}
                </Pressable>,
              ];
            })}
          </ScrollView>
          {quizOn && !onlyLeft ? <View style={styles.legend}><Text style={styles.legendText}>✓ 讀完了</Text><View style={styles.swatch} /><Text style={styles.legendText}>答題幾分</Text></View> : null}
        </SafeAreaView>
      </Animated.View>
    </SheetBackdrop></SafeAreaProvider>
  </PanelModal>;
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(30,29,27,0.34)' },
  // 還沒做的 is as tall as what is left (b14).
  wrapLeft: { width: '100%', maxHeight: '86%' }, hug: { flexGrow: 0, flexShrink: 1 }, sheetLeft: { flexGrow: 0, flexShrink: 1, paddingBottom: 8 }, fill: { flex: 1 },
  sheetWrap: { width: '100%', height: '86%' },
  sheet: { minHeight: 0, backgroundColor: theme.colors.surface, borderTopLeftRadius: theme.radius.card, borderTopRightRadius: theme.radius.card, overflow: 'hidden' },
  header: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.md, height: 38, marginTop: 7 },
  title: { flexShrink: 1, color: theme.colors.ink, fontSize: 18, fontWeight: '800' },
  close: { minWidth: theme.control.tap, minHeight: 38, alignItems: 'flex-end', justifyContent: 'center' },
  closeText: { color: theme.colors.primaryText, fontSize: theme.type.label.size, fontWeight: '800' },
  subtitle: { color: theme.colors.muted, fontSize: theme.type.caption.size, lineHeight: theme.type.caption.line, paddingHorizontal: theme.spacing.md, paddingBottom: 13 },
  tabs: { flexDirection: 'row', marginHorizontal: theme.spacing.md, marginBottom: theme.spacing.sm, padding: 3, borderRadius: 12, borderWidth: 1, borderColor: theme.colors.border }, tab: { flex: 1, minHeight: 29, borderRadius: 9, alignItems: 'center', justifyContent: 'center' }, tabOn: { backgroundColor: theme.colors.primarySoft }, tabText: { color: theme.colors.muted, fontSize: 15, fontWeight: '700' }, tabTextOn: { color: theme.colors.primaryText, fontWeight: '800' },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 14, paddingVertical: 9 }, legendText: { color: theme.colors.muted, fontSize: 14, marginRight: 9 }, swatch: { width: 14, height: 14, borderRadius: 4, backgroundColor: theme.colors.primarySoft }, allDone: { color: theme.colors.muted, fontSize: 16, textAlign: 'center', padding: theme.spacing.xl }, read: { color: theme.colors.primaryText, fontWeight: '800' }, missing: { color: theme.colors.muted, fontSize: 15, fontWeight: '600' },
  score: { width: roomFor(34), height: roomFor(30), borderRadius: 8, borderWidth: 1.6, borderColor: theme.colors.borderStrong, alignItems: 'center', justifyContent: 'center' }, scoreDone: { backgroundColor: theme.colors.primarySoft, borderColor: theme.colors.primarySoft }, scoreText: { color: theme.colors.ink, fontSize: 16, fontWeight: '800' }, noScore: { width: 34 },
  notice: { color: theme.colors.muted, fontSize: theme.type.caption.size, paddingHorizontal: theme.spacing.md, paddingBottom: theme.spacing.xs },
  list: { minHeight: 0 },
  // A heading that sticks gives its own style to a wrapper (ScrollViewStickyHeader.js), so the words keep theirs inside.
  monthText: { color: theme.colors.muted, fontSize: theme.type.caption.size, fontWeight: '700' },
  month: { backgroundColor: theme.colors.surfaceMuted, paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.xs, borderBottomWidth: theme.control.hairline, borderBottomColor: theme.colors.border },
  row: { minHeight: theme.control.tap, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.xs, borderBottomWidth: theme.control.hairline, borderBottomColor: theme.colors.border },
  date: { width: 84, color: theme.colors.muted, fontSize: 15 },
  passages: { flex: 1, color: theme.colors.ink, fontSize: theme.type.body.size, lineHeight: theme.type.body.line },
  today: { backgroundColor: `${theme.colors.primarySoft}70` },
  todayText: { color: theme.colors.ink, fontWeight: '800' },
});
