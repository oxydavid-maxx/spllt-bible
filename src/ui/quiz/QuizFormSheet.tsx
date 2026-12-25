import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { PanelModal } from '../PanelModal';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { shortDateLabel } from '../../domain/quiz';
import { ChoiceSheet } from '../ChoiceSheet';
import { theme } from '../Theme';
import { useAutoUpdateHold } from '../useAutoUpdateHold';
import { FORM_PAGE_SCRIPT, readFormDraft, readFormPageEvent, readFormPoints, readScorePage } from './formPageScript';
import type { DayQuiz } from './useDayQuiz';

/** Waits this long for a first sign of the page before offering the browser. */
export const FORM_PAGE_WAIT_MS = 15_000;

/** The church's form inside the app: its own page, a bar above it, and 回到讀經 once it is sent (光佑 2026-12-24). */
export function QuizFormSheet({ quiz }: { quiz: Pick<DayQuiz, 'form' | 'closeForm' | 'openInBrowser' | 'keepScore' | 'keepPoints' | 'keepDraft'> }) {
  const { form, closeForm, openInBrowser, keepScore, keepPoints, keepDraft } = quiz;
  // Android's back button and gesture reach a Modal only through onRequestClose.
  const back = useRef<() => void>(() => undefined);
  useAutoUpdateHold(form !== null, '正在答題');
  if (!form) return null;
  return <PanelModal visible animationType="slide" onRequestClose={() => back.current()} statusBarTranslucent><SafeAreaProvider><OpenForm key={`${form.date}:${form.url}`} form={form} close={closeForm} openInBrowser={openInBrowser} keepScore={keepScore} keepPoints={keepPoints} keepDraft={keepDraft} back={back} /></SafeAreaProvider></PanelModal>;
}

/** Loaded with the first form, not with the app. */
const webView = () => (require('@expo/dom-webview') as typeof import('@expo/dom-webview')).DomWebView;

function OpenForm({ form, close, openInBrowser, keepScore, keepPoints, keepDraft, back }: { form: NonNullable<DayQuiz['form']>; close: DayQuiz['closeForm']; openInBrowser: () => void; keepScore: DayQuiz['keepScore']; keepPoints: DayQuiz['keepPoints']; keepDraft: DayQuiz['keepDraft']; back: { current: () => void } }) {
  const [DomWebView] = useState(() => webView());
  const [shown, setShown] = useState(false);
  const [slow, setSlow] = useState(false);
  // Looking at an answered day again: its score page, nothing to send.
  const [sent, setSent] = useState(form.answered);
  const touched = useRef(false), sentRef = useRef(false);
  useEffect(() => { if (shown) return; const timer = setTimeout(() => setSlow(true), FORM_PAGE_WAIT_MS); return () => clearTimeout(timer); }, [shown]);
  const [leaving, setLeaving] = useState(false);
  const leave = useCallback(() => {
    if (sentRef.current || !touched.current) { close(sentRef.current); return; }
    setLeaving(true);
  }, [close]);
  back.current = leave;
  // The phone ran out of memory and closed the page: a sent answer is sent; anything else starts again when asked.
  const lost = () => { if (sentRef.current || form.answered) close(sentRef.current); else { touched.current = false; setShown(false); setSlow(true); } };
  const onMessage = (event: { nativeEvent: { data: string } }) => {
    const what = readFormPageEvent(event.nativeEvent.data);
    if (what === 'signin') { openInBrowser(); return; }
    if (what === 'touched') touched.current = true;
    const draft = readFormDraft(event.nativeEvent.data);
    if (draft && !form.answered && !sentRef.current) keepDraft(form.date, draft);
    const page = readScorePage(event.nativeEvent.data);
    if (page && !form.answered) keepScore(form.date, page);
    const points = readFormPoints(event.nativeEvent.data);
    if (points && !form.answered) keepPoints(form.date, points);
    if (!form.answered && (what === 'submitted' || what === 'score')) { sentRef.current = true; setSent(true); }
    if (what) { setShown(true); setSlow(false); }
  };
  return <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={styles.screen}>
    <View style={styles.bar}>
      <Pressable accessibilityRole="button" accessibilityLabel="關閉答題" onPress={leave} style={styles.close}><MaterialCommunityIcons name="close" size={23} color={theme.colors.ink} /></Pressable>
      <Text accessibilityRole="header" style={styles.title}>{`${shortDateLabel(form.date).split(' ')[0]} 答題`}</Text>
      <View style={styles.close} />
    </View>
    {form.who && !sent ? <Text style={styles.filled}>教會的 Google 表單・名字和小組已帶入</Text> : null}
    <View style={styles.page}>
      <DomWebView source={{ uri: form.url }} injectedJavaScript={FORM_PAGE_SCRIPT} onMessage={onMessage} onContentProcessDidTerminate={lost} onRenderProcessGone={lost} containerStyle={styles.web} style={styles.web} />
      {shown ? null : <View style={styles.wait}>
        {slow ? <><Text style={styles.waitText}>表單沒有打開，請檢查網路。</Text>
          <Pressable accessibilityRole="button" onPress={openInBrowser} style={styles.done}><Text style={styles.doneText}>改用瀏覽器打開</Text></Pressable></>
          : <><ActivityIndicator size="large" color={theme.colors.primary} /><Text style={styles.waitText}>正在打開教會的表單…</Text></>}
      </View>}
    </View>
    {sent ? <View style={styles.foot}><Pressable accessibilityRole="button" accessibilityLabel="回到讀經" onPress={leave} style={styles.done}><Text style={styles.doneText}>回到讀經</Text></Pressable></View> : null}
    {leaving ? <ChoiceSheet choice={{ title: '還沒送出', body: '答過的先幫你留著。', primary: '繼續答', secondary: '先離開', onSecondary: () => close(false) }} onClose={() => setLeaving(false)} /> : null}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.surface },
  bar: { minHeight: 52, borderBottomWidth: 1, borderBottomColor: theme.colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, close: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
  title: { color: theme.colors.ink, fontSize: 18, fontWeight: '800' },
  filled: { color: theme.colors.primaryText, backgroundColor: `${theme.colors.primarySoft}70`, fontSize: 16, fontWeight: '700', paddingHorizontal: theme.spacing.lg, paddingVertical: 8, lineHeight: 21 },
  page: { flex: 1 }, web: { flex: 1 },
  wait: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: theme.colors.surface, alignItems: 'center', justifyContent: 'center', gap: theme.spacing.md, padding: theme.spacing.xl }, waitText: { color: theme.colors.muted, fontSize: 16 },
  foot: { paddingHorizontal: 26, paddingVertical: 12, borderTopWidth: 1, borderTopColor: theme.colors.border },
  done: { minHeight: 52, borderRadius: 26, paddingHorizontal: theme.spacing.xl, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.primaryFill }, doneText: { color: theme.colors.white, fontSize: 18, fontWeight: '800' },
});
