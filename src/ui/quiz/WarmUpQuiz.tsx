import { useEffect, useState, useSyncExternalStore } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useAuthSnapshot } from '../../services/authSession';
import { PanelModal } from '../PanelModal';
import { theme } from '../Theme';
import { useAutoUpdateHold } from '../useAutoUpdateHold';
import { WARM_UP } from './warmUpQuestions';

/** 先玩幾題 (光佑 2026-12-26): what 答題 opens before 1 January 2027. Nothing here is sent, kept or counted. */
export function WarmUpPage({ onClose }: { onClose: () => void }) {
  const [at, setAt] = useState(0), [picked, setPicked] = useState<number | null>(null), [right, setRight] = useState(0);
  const question = WARM_UP[at];
  const pick = (index: number) => { if (picked !== null || !question) return; setPicked(index); if (index === question.answer) setRight((count) => count + 1); };
  return <SafeAreaView style={styles.page}>
    <View style={styles.head}>
      <Pressable accessibilityRole="button" accessibilityLabel="關閉" hitSlop={8} onPress={onClose} style={styles.close}><MaterialCommunityIcons name="close" size={24} color={theme.colors.ink} /></Pressable>
      <Text accessibilityRole="header" style={styles.title}>先玩幾題</Text><View style={styles.close} />
    </View>
    <Text style={styles.note}>{'好玩的，不算分。\n1 月 1 日開始，每天的題目在這裡。'}</Text>
    <ScrollView contentContainerStyle={styles.content}>
      {question ? <>
        <Text style={styles.count}>{`第 ${at + 1} 題，共 ${WARM_UP.length} 題`}</Text>
        <Text accessibilityRole="header" style={styles.ask}>{question.ask}</Text>
        {question.choices.map((choice, index) => {
          const good = picked !== null && index === question.answer, bad = picked === index && !good;
          return <Pressable key={choice} accessibilityRole="button" accessibilityLabel={good ? `${choice}，答對` : bad ? `${choice}，不是這個` : choice} accessibilityState={{ disabled: picked !== null, selected: picked === index }} disabled={picked !== null} onPress={() => pick(index)} style={[styles.choice, good && styles.good, bad && styles.bad]}>
            <Text style={[styles.choiceText, good && styles.goodText]}>{choice}</Text>
            {good ? <MaterialCommunityIcons name="check" size={22} color={theme.colors.white} /> : null}
          </Pressable>;
        })}
        {picked === null ? null : <>
          <Text accessibilityLiveRegion="polite" style={styles.told}>{`${picked === question.answer ? '答對了！' : `是「${question.choices[question.answer]}」。`}${question.note}`}</Text>
          <Pressable accessibilityRole="button" onPress={() => { setAt(at + 1); setPicked(null); }} style={styles.next}><Text style={styles.nextText}>{at + 1 < WARM_UP.length ? '下一題' : '看結果'}</Text></Pressable>
        </>}
      </> : <View style={styles.end}>
        <Text accessibilityRole="header" style={styles.score}>{`答對 ${right} 題`}</Text>
        <Text style={styles.told}>1 月 1 日，從創世記第 1–2 章開始，一起讀。</Text>
        <Pressable accessibilityRole="button" onPress={onClose} style={styles.next}><Text style={styles.nextText}>去讀經</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={() => { setAt(0); setPicked(null); setRight(0); }} style={styles.again}><Text style={styles.againText}>再玩一次</Text></Pressable>
      </View>}
    </ScrollView>
  </SafeAreaView>;
}

let open = false;
const listeners = new Set<() => void>();
const set = (next: boolean) => { open = next; listeners.forEach((listener) => listener()); };
export const playWarmUp = (): void => set(true);
export function WarmUpHost() {
  const shown = useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => open, () => open);
  const { epoch } = useAuthSnapshot();
  useEffect(() => () => set(false), [epoch]);
  useAutoUpdateHold(shown, '小測驗開著');
  if (!shown) return null;
  return <PanelModal visible animationType="slide" onRequestClose={() => set(false)}><SafeAreaProvider><WarmUpPage onClose={() => set(false)} /></SafeAreaProvider></PanelModal>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: theme.colors.background },
  head: { minHeight: 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6 }, close: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center', color: theme.colors.ink, fontSize: 20, lineHeight: 28, fontWeight: '800' },
  note: { color: theme.colors.muted, fontSize: 15, lineHeight: 22, textAlign: 'center', paddingHorizontal: 20 },
  content: { padding: 20, gap: 12 }, count: { color: theme.colors.muted, fontSize: 15, lineHeight: 22 },
  ask: { color: theme.colors.ink, fontSize: 22, lineHeight: 32, fontWeight: '800', marginBottom: 6 },
  choice: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 14, borderWidth: 1, borderColor: theme.colors.borderStrong, backgroundColor: theme.colors.surface },
  choiceText: { flexShrink: 1, color: theme.colors.ink, fontSize: 18, lineHeight: 26, fontWeight: '700' },
  good: { backgroundColor: theme.colors.primaryFill, borderColor: theme.colors.primary }, goodText: { color: theme.colors.white }, bad: { opacity: 0.55 },
  told: { color: theme.colors.ink, fontSize: 17, lineHeight: 26, marginTop: 4 },
  next: { marginTop: 8, minHeight: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.primaryFill }, nextText: { color: theme.colors.white, fontSize: 18, fontWeight: '800' },
  end: { gap: 8, paddingTop: 24 }, score: { color: theme.colors.primaryText, fontSize: 30, lineHeight: 40, fontWeight: '800' },
  again: { minHeight: 48, alignItems: 'center', justifyContent: 'center' }, againText: { color: theme.colors.primaryText, fontSize: 16, fontWeight: '700' },
});
