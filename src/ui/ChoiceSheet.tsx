import { useEffect, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { PanelModal } from './PanelModal';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useAuthSnapshot } from '../services/authSession';
import { theme } from './Theme';
import { useAutoUpdateHold } from './useAutoUpdateHold';

/** One thing to say and one or two answers, from the bottom of the screen (光佑 2026-12-24, 第十七版 b8, c5–c7, e8). */
export interface Choice { title: string; body?: string; primary: string; onPrimary?: () => void; danger?: boolean; secondary?: string; onSecondary?: () => void }

export function ChoiceSheet({ choice, onClose }: { choice: Choice; onClose: () => void }) {
  return <View accessibilityViewIsModal style={styles.dim}>
    <Pressable accessible={false} importantForAccessibility="no" style={styles.outside} onPress={onClose} />
    <View style={[styles.sheet, !choice.secondary && styles.alone]}><SafeAreaView edges={['bottom']}>
      <Text accessibilityRole="header" style={styles.title}>{choice.title}</Text>
      {choice.body ? <Text style={styles.body}>{choice.body}</Text> : null}
      <Pressable accessibilityRole="button" onPress={() => { onClose(); choice.onPrimary?.(); }} style={[styles.big, choice.danger && styles.danger]}><Text style={styles.bigText}>{choice.primary}</Text></Pressable>
      {choice.secondary ? <Pressable accessibilityRole="button" onPress={() => { onClose(); choice.onSecondary?.(); }} style={styles.link}><Text style={styles.linkText}>{choice.secondary}</Text></Pressable> : null}
    </SafeAreaView></View>
  </View>;
}

let asked: Choice | null = null;
const listeners = new Set<() => void>();
const set = (next: Choice | null) => { asked = next; listeners.forEach((listener) => listener()); };
/** From anywhere, in place of the system's own alert. */
export const askChoice = (choice: Choice): void => set(choice);
export function ChoiceHost() {
  const choice = useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => asked, () => asked);
  const open = choice !== null;
  // A question asked of one member is not left for the next who signs in.
  const { epoch } = useAuthSnapshot();
  useEffect(() => () => set(null), [epoch]);
  useAutoUpdateHold(open, '問題開著');
  if (!choice) return null;
  return <PanelModal visible transparent animationType="fade" statusBarTranslucent onRequestClose={() => set(null)}><SafeAreaProvider><ChoiceSheet choice={choice} onClose={() => set(null)} /></SafeAreaProvider></PanelModal>;
}

const styles = StyleSheet.create({
  dim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, justifyContent: 'flex-end', backgroundColor: 'rgba(30,29,27,0.42)' }, outside: { flex: 1 },
  sheet: { backgroundColor: theme.colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, paddingTop: 22, paddingBottom: 14 },
  alone: { paddingBottom: 26 },
  title: { color: theme.colors.ink, fontSize: 21, lineHeight: 28, fontWeight: '800' }, body: { color: theme.colors.muted, fontSize: 16, lineHeight: 24, marginTop: 6 },
  big: { marginTop: 16, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.primaryFill }, danger: { backgroundColor: theme.colors.dangerFill }, bigText: { color: theme.colors.white, fontSize: 18, fontWeight: '800' },
  link: { minHeight: 48, alignItems: 'center', justifyContent: 'center' }, linkText: { color: theme.colors.primaryText, fontSize: 16, fontWeight: '700' },
});
