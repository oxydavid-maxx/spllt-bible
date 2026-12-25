import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PanelModal } from '../PanelModal';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import type { QuizIdentitySetting } from '../../domain/quiz';
import { theme } from '../Theme';
import { useAutoUpdateHold } from '../useAutoUpdateHold';
import { GROUP_SAVE_FAILED, takenLine } from './quizModel';
import type { DayQuiz } from './useDayQuiz';

/**
 * The first 答題 of a member who has not chosen a small group: choose it once and the form opens by itself, filled in.
 * Without it the form cannot be filled in and the points cannot find the answer. Changed later on 我的帳戶.
 */
export function QuizGroupAsk({ quiz }: { quiz: Pick<DayQuiz, 'ask' | 'answerAsk'> }) {
  const { ask, answerAsk } = quiz;
  const [setting, setSetting] = useState<QuizIdentitySetting | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [seen, setSeen] = useState(0);
  const client = ask?.client ?? null;
  useEffect(() => {
    setSetting(null); setFailed(null); setSaving(false);
    if (!client) return;
    let current = true;
    client.getIdentity().then((value) => { if (current) setSetting(value); }, () => { if (current) setFailed('沒有連上，請檢查網路再試一次。'); });
    return () => { current = false; };
  }, [client]);
  useAutoUpdateHold(ask !== null, '正在選小組');
  if (!ask) return null;
  const choose = async (group: string) => {
    if (saving) return;
    setSaving(true); setFailed(null);
    try { await ask.client.saveGroup(group); answerAsk(true); } catch (failure) { setFailed((failure as { code?: unknown } | null)?.code === 'NAME_TAKEN' ? `${takenLine(setting?.identity.name ?? '', group)}名字在我的帳戶改。` : GROUP_SAVE_FAILED); setSaving(false); }
  };
  const cancel = () => { if (!saving) answerAsk(false); }, rows = setting?.groupOptions ?? [], below = Math.max(0, rows.length - seen);
  return <PanelModal visible transparent animationType="fade" statusBarTranslucent onRequestClose={cancel}><SafeAreaProvider><View style={styles.dim}>
    <Pressable accessible={false} importantForAccessibility="no" style={styles.outside} onPress={cancel} />
    <View accessibilityViewIsModal style={styles.sheet}><SafeAreaView edges={['bottom']} style={styles.inner}>
      <Text accessibilityRole="header" style={styles.title}>你的小組</Text>
      {setting || failed ? null : <ActivityIndicator color={theme.colors.primary} />}
      <ScrollView style={styles.list} scrollEventThrottle={100} onLayout={(event) => { const { height } = event.nativeEvent.layout; setSeen((now) => Math.max(now, Math.floor(height / ROW))); }} onScroll={({ nativeEvent: at }) => setSeen(Math.floor((at.contentOffset.y + at.layoutMeasurement.height + 4) / ROW))}>
        {rows.map((group) => <Pressable key={group} accessibilityRole="radio" accessibilityState={{ checked: false, disabled: saving }} accessibilityLabel={group} disabled={saving} onPress={() => { void choose(group); }} style={[styles.row, styles.line]}><Text style={styles.name}>{group}</Text></Pressable>)}
      </ScrollView>
      {failed ? <Text accessibilityRole="alert" style={styles.failed}>{failed}</Text> : below > 0 ? <Text accessible={false} style={styles.more}>{`往下還有 ${below} 個 ▾`}</Text> : null}
    </SafeAreaView></View>
  </View></SafeAreaProvider></PanelModal>;
}
const ROW = 43;

const styles = StyleSheet.create({
  dim: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(30,29,27,0.42)' }, outside: { flex: 1, minHeight: 146 },
  sheet: { flexShrink: 1, backgroundColor: theme.colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, paddingTop: 22, paddingBottom: 11 }, inner: { flexShrink: 1 },
  title: { color: theme.colors.ink, fontSize: 21, lineHeight: 28, fontWeight: '800', marginBottom: 11 }, list: { flexGrow: 0, flexShrink: 1 },
  row: { height: ROW, justifyContent: 'center' }, line: { borderTopWidth: 1, borderTopColor: theme.colors.background }, name: { color: theme.colors.ink, fontSize: 17, fontWeight: '700' }, more: { color: theme.colors.muted, fontSize: 14, textAlign: 'center', paddingTop: 10 },
  failed: { color: theme.colors.danger, fontSize: theme.type.label.size, lineHeight: theme.type.label.line },
});
