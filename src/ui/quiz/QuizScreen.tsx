import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { ActionSheet } from '../gamification/ActionSheet';
import { theme } from '../Theme';
import { useAutoUpdateHold } from '../useAutoUpdateHold';
import { subscribeAppActive } from '../../services/appVisibility';
import type { QuizDayView, QuizWrongAnswer } from '../../domain/quiz';
import { GroupPicker } from './GroupPicker';
import { useMemberAccess } from './accessStore';
import { QuizApiError } from '../../services/quizClient';
import { GROUP_CHANGED, identityLabel, missingRequired, othersLine, pickedLine, requiredLine, scopeLine, scoreLine, SCORE_PENDING, SUBMIT_FAILED, SUBMIT_UNCERTAIN, submitLabel, todayLabel, weekDayLine, weekLine, wrongHeading } from './quizModel';

/**
 * 答題 (光佑 2026-12-12, mock t1–t3): the day's questions from the church's Google Form, all on one page, answered
 * here and sent back to the same form, so the teachers' spreadsheet keeps scoring as before. After sending: the
 * score the form gave, its own full mark, and the right answer of each question missed. No questions on Sundays.
 */
export function QuizScreen() {
  const access = useMemberAccess();
  const client = access.client;
  const [day, setDay] = useState<QuizDayView | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [picks, setPicks] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendFailed, setSendFailed] = useState(false);
  // An earlier send got no reply from the form: it may be there. Sending again is asked for, never automatic.
  const [uncertain, setUncertain] = useState(false);
  const [missing, setMissing] = useState<number[]>([]);
  const [groupChanged, setGroupChanged] = useState(false);
  const [identityOpen, setIdentityOpen] = useState(false);
  const [weekOpen, setWeekOpen] = useState(false);
  const request = useRef(0);
  const dayRef = useRef(day); dayRef.current = day;

  const load = useCallback(() => {
    if (!client) return;
    const mine = ++request.current;
    setLoadFailed(false);
    void client.getToday().then((value) => {
      if (request.current !== mine) return;
      // Another day's picks do not carry over.
      if (dayRef.current && dayRef.current.date !== value.date) { setPicks({}); setConfirming(false); setSendFailed(false); }
      setDay(value);
      setUncertain(value.sendUncertain);
      access.setWaiting(value.state === 'open');
    }).catch(() => { if (request.current === mine) setLoadFailed(true); });
  }, [client]);
  // Read when the tab is opened and on each return to the app; never on a timer.
  useFocusEffect(useCallback(() => { load(); return () => { request.current++; }; }, [load]));
  useEffect(() => subscribeAppActive(() => { if (!sending) load(); }), [load, sending]);

  const picked = Object.keys(picks).length;
  // Answers picked and not sent yet: a downloaded update waits for them.
  useAutoUpdateHold(picked > 0 && day?.state === 'open', '答題還沒送出');

  const submit = async () => {
    if (!client || !day || day.state !== 'open' || sending || picked === 0) return;
    if (!day.identity.group || !day.identity.name) { setIdentityOpen(true); return; }
    // The form sends the page back when a required question is empty: said here, with which ones.
    const unanswered = missingRequired(day.questions, picks);
    setMissing(unanswered);
    if (unanswered.length > 0) return;
    if (picked < day.questions.length && !confirming) { setConfirming(true); return; }
    setSending(true); setSendFailed(false);
    try {
      const done = await client.submit(day.date, picks, uncertain);
      setDay(done); setPicks({}); setConfirming(false); setUncertain(false); setGroupChanged(false);
      access.setWaiting(false);
    } catch (reason) {
      const code = reason instanceof QuizApiError ? reason.code : '';
      if (code === 'QUIZ_SUBMIT_UNCERTAIN') setUncertain(true);
      else if (code === 'QUIZ_REQUIRED_MISSING' && reason instanceof QuizApiError) setMissing(reason.missing);
      else if (code === 'QUIZ_GROUP_REQUIRED') {
        // The form's list changed under a saved group: ask for it again from the day's own list.
        setGroupChanged(true); setIdentityOpen(true);
        void client.getToday().then((value) => { setDay(value); }).catch(() => undefined);
      } else setSendFailed(true);
    } finally { setSending(false); }
  };
  const readScoreAgain = async () => {
    if (!client || !day || sending) return;
    setSending(true);
    try { setDay(await client.submit(day.date, {})); } catch { /* still pending; the button stays */ } finally { setSending(false); }
  };

  if (!day) {
    return <View style={styles.center}>
      {loadFailed ? <>
        <Text accessibilityRole="alert" style={styles.body}>暫時讀不到今天的題目。</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="再試一次" onPress={load} style={styles.outline}><Text style={styles.outlineText}>再試一次</Text></Pressable>
      </> : <ActivityIndicator color={theme.colors.primary} />}
    </View>;
  }

  const header = (note: string) => <View style={styles.card}>
    <View style={styles.headRow}>
      <Text accessibilityRole="header" style={styles.date}>{todayLabel(day.date)}</Text>
      {day.state === 'open' || day.state === 'done' ? <Pressable
        testID="quiz-identity"
        accessibilityRole="button"
        accessibilityLabel={day.identity.group ? `答題的名字和小組，${identityLabel(day.identity)}` : '選小組'}
        disabled={day.state === 'done'}
        onPress={() => setIdentityOpen(true)}
        style={[styles.chip, !day.identity.group && styles.chipAsk]}
      ><Text style={[styles.chipText, !day.identity.group && styles.chipAskText]} numberOfLines={1}>{identityLabel(day.identity)}</Text></Pressable> : null}
    </View>
    {note ? <Text style={styles.note}>{note}</Text> : null}
  </View>;

  const week = <>
    {day.week.formDays > 0 || day.week.answeredDays > 0 ? <Text style={styles.week}>{weekLine(day.week)}</Text> : null}
    {day.week.days.length > 0 ? <Pressable accessibilityRole="button" accessibilityLabel="看這週的答題" accessibilityState={{ expanded: weekOpen }} onPress={() => setWeekOpen((open) => !open)} style={styles.outline}>
      <Text style={styles.outlineText}>看這週的答題</Text>
    </Pressable> : null}
    {weekOpen ? <View style={styles.weekList}>{day.week.days.map((item) => <Text key={item.date} style={styles.body}>{weekDayLine(item)}</Text>)}</View> : null}
  </>;

  const identitySheet = <IdentitySheet
    visible={identityOpen}
    day={day}
    notice={groupChanged ? GROUP_CHANGED : null}
    onClose={() => setIdentityOpen(false)}
    onSave={async (name, group) => {
      if (!client) return;
      await client.saveIdentity(name, group);
      setDay((current) => current ? { ...current, identity: { name, group } } : current);
      setIdentityOpen(false); setGroupChanged(false);
    }}
  />;

  if (day.state === 'rest' || day.state === 'none' || day.state === 'unavailable') {
    return <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.date}>{todayLabel(day.date)}</Text>
        {day.state === 'rest' ? <>
          <Text style={styles.body}>主日沒有題目，好好休息、來聚會。</Text>
          <Text style={styles.body}>明天早上就有新的題目。</Text>
        </> : day.state === 'none' ? <Text style={styles.body}>今天的題目還沒放上來，晚一點再來看看。</Text> : <>
          <Text accessibilityRole="alert" style={styles.body}>暫時讀不到今天的題目。</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="再試一次" onPress={load} style={styles.outline}><Text style={styles.outlineText}>再試一次</Text></Pressable>
        </>}
        {week}
      </View>
    </ScrollView>;
  }

  if (day.state === 'done' && day.result) {
    const result = day.result;
    const score = scoreLine(result);
    return <ScrollView contentContainerStyle={styles.page}>
      {header('已送到教會的答題表單，Excel 照樣計分')}
      <View style={[styles.card, styles.scoreCard]}>
        {score ? <Text accessibilityLabel={`${score.score} ${score.outOf}`} style={styles.scoreOutOf}><Text style={styles.score}>{score.score}</Text>{` ${score.outOf}`}</Text> : <>
          <Text style={styles.body}>{result.scorePending ? SCORE_PENDING : '已經送到教會的表單了；這份表單不顯示分數。'}</Text>
          {result.scorePending ? <Pressable accessibilityRole="button" accessibilityLabel="再讀一次分數" accessibilityState={{ busy: sending }} disabled={sending} onPress={() => { void readScoreAgain(); }} style={styles.outline}>
            <Text style={styles.outlineText}>{sending ? '讀取中…' : '再讀一次分數'}</Text>
          </Pressable> : null}
        </>}
      </View>
      {result.wrong.length > 0 ? <Text accessibilityRole="header" style={styles.section}>{wrongHeading(result)}</Text> : null}
      {result.wrong.map((wrong) => <WrongCard key={wrong.title} wrong={wrong} />)}
      {othersLine(result) ? <Text style={styles.others}>{othersLine(result)}</Text> : null}
    </ScrollView>;
  }

  return <View style={styles.flex}>
    <ScrollView contentContainerStyle={styles.page}>
      {header(scopeLine(day))}
      {!day.identity.group ? <View style={[styles.card, styles.askCard]}>
        <Text style={styles.body}>送出前先選你的小組，答案才會記在你的名字下。</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="選我的小組" onPress={() => setIdentityOpen(true)} style={styles.outline}><Text style={styles.outlineText}>選我的小組</Text></Pressable>
      </View> : null}
      {day.questions.map((question) => <View key={question.id} style={styles.card}>
        <Text style={styles.question}>{question.title}{question.required ? <Text style={styles.required}>{'　必答'}</Text> : null}</Text>
        {question.options.map((option) => {
          const selected = picks[question.id] === option;
          return <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityLabel={option}
            accessibilityState={{ checked: selected, disabled: sending }}
            disabled={sending}
            onPress={() => { setPicks((current) => ({ ...current, [question.id]: option })); setConfirming(false); setMissing([]); }}
            style={[styles.option, selected && styles.optionPicked]}
          >
            <Text style={[styles.optionText, selected && styles.optionPickedText]}>{option}</Text>
          </Pressable>;
        })}
      </View>)}
    </ScrollView>
    <View style={styles.bar}>
      {missing.length > 0 ? <Text accessibilityRole="alert" style={styles.failed}>{requiredLine(missing)}</Text>
        : uncertain ? <Text accessibilityRole="alert" style={styles.failed}>{SUBMIT_UNCERTAIN}</Text>
        : sendFailed ? <Text accessibilityRole="alert" style={styles.failed}>{SUBMIT_FAILED}</Text> : null}
      <View style={styles.barRow}>
        <Text style={styles.picked}>{pickedLine(picked, day.questions.length)}</Text>
        <Pressable
          testID="quiz-submit"
          accessibilityRole="button"
          accessibilityLabel={submitLabel({ picked, total: day.questions.length, confirming, sending, failed: sendFailed, uncertain })}
          accessibilityState={{ disabled: picked === 0 || sending, busy: sending }}
          disabled={picked === 0 || sending}
          onPress={() => { void submit(); }}
          style={[styles.submit, (picked === 0 || sending) && styles.submitOff]}
        >
          <Text style={[styles.submitText, (picked === 0 || sending) && styles.submitTextOff]} numberOfLines={1} adjustsFontSizeToFit>{submitLabel({ picked, total: day.questions.length, confirming, sending, failed: sendFailed, uncertain })}</Text>
        </Pressable>
      </View>
    </View>
    {identitySheet}
  </View>;
}

function WrongCard({ wrong }: { wrong: QuizWrongAnswer }) {
  return <View style={styles.card}>
    <Text style={styles.question}>{wrong.title}</Text>
    {wrong.chosen === null ? <Text style={styles.note}>這題沒有選</Text> : null}
    {wrong.options.map((option) => {
      const chosen = option === wrong.chosen, correct = option === wrong.correct;
      const mark = chosen ? '你選的' : correct ? '正確答案' : null;
      return <View key={option} accessible accessibilityLabel={mark ? `${option}，${mark}` : option} style={[styles.option, chosen && styles.optionWrong, correct && styles.optionRight]}>
        <Text style={styles.optionText}>{option}{mark ? <Text style={styles.mark}>{`　← ${mark}`}</Text> : null}</Text>
      </View>;
    })}
    {/* A form whose options the app could not match still says what was right. */}
    {wrong.options.length === 0 && wrong.correct ? <Text style={styles.body}>{`正確答案：${wrong.correct}`}</Text> : null}
  </View>;
}

function IdentitySheet({ visible, day, notice, onClose, onSave }: { visible: boolean; day: QuizDayView; notice: string | null; onClose: () => void; onSave: (name: string, group: string) => Promise<void> }) {
  const [name, setName] = useState<string | null>(null);
  const [group, setGroup] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const shownName = name ?? day.identity.name;
  const shownGroup = group ?? day.identity.group;
  const ready = shownName.trim().length > 0 && shownGroup !== null;
  const save = async () => {
    if (!ready || saving) return;
    setSaving(true); setFailed(false);
    try { await onSave(shownName.trim(), shownGroup); setName(null); setGroup(null); } catch { setFailed(true); } finally { setSaving(false); }
  };
  return <ActionSheet visible={visible} title="答題的名字和小組" onClose={() => { if (!saving) onClose(); }}>
    {notice ? <Text accessibilityRole="alert" style={styles.failed}>{notice}</Text> : null}
    <Text style={styles.note}>會填在表單的「姓名」和「所屬小組」。</Text>
    <Text style={styles.label}>名字</Text>
    <TextInput testID="quiz-name" accessibilityLabel="名字" value={shownName} onChangeText={setName} editable={!saving} maxLength={40} style={styles.input} />
    <Text style={styles.label}>我的小組</Text>
    <GroupPicker value={shownGroup} options={day.groupOptions} onChange={setGroup} disabled={saving} />
    {failed ? <Text accessibilityRole="alert" style={styles.failed}>沒有存到，請檢查網路後再按一次。</Text> : null}
    <Pressable testID="quiz-identity-save" accessibilityRole="button" accessibilityLabel="存好" accessibilityState={{ disabled: !ready || saving, busy: saving }} disabled={!ready || saving} onPress={() => { void save(); }} style={[styles.submit, styles.sheetSubmit, (!ready || saving) && styles.submitOff]}>
      <Text style={[styles.submitText, (!ready || saving) && styles.submitTextOff]}>{saving ? '儲存中…' : '存好'}</Text>
    </Pressable>
  </ActionSheet>;
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: theme.colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: theme.spacing.md, padding: theme.spacing.xl, backgroundColor: theme.colors.background },
  page: { padding: theme.spacing.md, gap: theme.spacing.md, backgroundColor: theme.colors.background, flexGrow: 1 },
  card: { padding: 14, gap: theme.spacing.sm, borderRadius: theme.radius.card, borderWidth: theme.control.hairline, borderColor: theme.colors.border, backgroundColor: theme.colors.surface },
  askCard: { backgroundColor: theme.colors.accentSoft, borderColor: theme.colors.accent },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.sm },
  date: { color: theme.colors.ink, fontSize: theme.type.title.size, lineHeight: theme.type.title.line, fontWeight: '700', flexShrink: 0 },
  chip: { minHeight: 32, justifyContent: 'center', paddingHorizontal: theme.spacing.md, borderRadius: theme.radius.pill, borderWidth: theme.control.hairline, borderColor: theme.colors.border, backgroundColor: theme.colors.background, flexShrink: 1 },
  chipText: { color: theme.colors.primary, fontSize: theme.type.label.size, fontWeight: '700' },
  chipAsk: { borderColor: theme.colors.accent, backgroundColor: theme.colors.accentSoft },
  chipAskText: { color: theme.colors.accent },
  note: { color: theme.colors.muted, fontSize: theme.type.label.size, lineHeight: theme.type.label.line },
  body: { color: theme.colors.ink, fontSize: theme.type.body.size, lineHeight: theme.type.body.line + 2 },
  question: { color: theme.colors.ink, fontSize: theme.type.heading.size, lineHeight: theme.type.heading.line, fontWeight: '800' },
  option: { minHeight: theme.control.tap, justifyContent: 'center', paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.sm, borderRadius: theme.radius.button, borderWidth: theme.control.hairline, borderColor: theme.colors.borderStrong, backgroundColor: theme.colors.surface },
  required: { color: theme.colors.danger, fontSize: theme.type.label.size, fontWeight: '700' },
  optionPicked: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  optionText: { color: theme.colors.ink, fontSize: theme.type.body.size, lineHeight: theme.type.body.line },
  optionPickedText: { color: theme.colors.white, fontWeight: '700' },
  optionWrong: { backgroundColor: theme.colors.accentSoft, borderColor: theme.colors.accent },
  optionRight: { backgroundColor: theme.colors.primarySoft, borderColor: theme.colors.primary },
  mark: { color: theme.colors.ink },
  bar: { paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.md, gap: theme.spacing.sm, borderTopWidth: theme.control.hairline, borderTopColor: theme.colors.border, backgroundColor: theme.colors.surface },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md },
  picked: { color: theme.colors.muted, fontSize: theme.type.body.size, flexShrink: 0 },
  submit: { flex: 1, minHeight: theme.control.cta, alignItems: 'center', justifyContent: 'center', paddingHorizontal: theme.spacing.md, borderRadius: 16, backgroundColor: theme.colors.primary },
  sheetSubmit: { flex: 0 },
  submitOff: { backgroundColor: theme.colors.border },
  submitText: { color: theme.colors.white, fontSize: theme.type.heading.size, fontWeight: '800' },
  submitTextOff: { color: theme.colors.muted },
  failed: { color: theme.colors.danger, fontSize: theme.type.label.size, lineHeight: theme.type.label.line },
  scoreCard: { alignItems: 'center', paddingVertical: theme.spacing.xxl },
  score: { color: theme.colors.primary, fontSize: 56, lineHeight: 64, fontWeight: '800' },
  scoreOutOf: { color: theme.colors.muted, fontSize: theme.type.metric.size, fontWeight: '700' },
  section: { color: theme.colors.ink, fontSize: theme.type.heading.size, fontWeight: '800', paddingHorizontal: theme.spacing.xs },
  others: { color: theme.colors.muted, fontSize: theme.type.body.size, paddingHorizontal: theme.spacing.xs },
  week: { marginTop: theme.spacing.sm, color: theme.colors.primary, fontSize: theme.type.heading.size, lineHeight: theme.type.heading.line, fontWeight: '800' },
  weekList: { gap: theme.spacing.xs },
  outline: { minHeight: theme.control.tap, alignItems: 'center', justifyContent: 'center', paddingHorizontal: theme.spacing.lg, borderRadius: theme.radius.button, borderWidth: 2, borderColor: theme.colors.primary, backgroundColor: theme.colors.surface },
  outlineText: { color: theme.colors.primary, fontSize: theme.type.body.size, fontWeight: '800' },
  label: { color: theme.colors.ink, fontSize: theme.type.label.size, fontWeight: '800' },
  input: { minHeight: theme.control.cta, paddingHorizontal: theme.spacing.lg, borderRadius: theme.radius.button, borderWidth: theme.control.hairline, borderColor: theme.colors.borderStrong, backgroundColor: theme.colors.surfaceMuted, color: theme.colors.ink, fontSize: theme.type.heading.size },
});
