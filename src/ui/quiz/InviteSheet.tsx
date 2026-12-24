import { useState, useSyncExternalStore } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import type { QuizPointsMonth } from '../../domain/quiz';
import { theme } from '../Theme';
import { useAutoUpdateHold } from '../useAutoUpdateHold';
import { BranchArt } from '../watercolor/Watercolor';
import { inviteErrorText } from './JoinGate';
import { useMemberAccess } from './accessStore';

/**
 * A member without the invitation code has the same three tabs (光佑 2026-12-24, 第十七版 b13, d13): the reader works,
 * and 答題, 公告 and 積分 each ask for the code, once, on this one sheet.
 */
let open = false;
const listeners = new Set<() => void>();
const set = (next: boolean) => { open = next; listeners.forEach((listener) => listener()); };
export const askInvite = (): void => set(true);

export function InviteSheet() {
  const shown = useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => open, () => open);
  const access = useMemberAccess();
  const [code, setCode] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useAutoUpdateHold(shown, '填邀請碼');
  if (!shown) return null;
  const close = () => { if (!saving) { setError(null); setCode(''); set(false); } };
  const submit = async () => {
    if (!code.trim() || saving || !access.client) return;
    setSaving(true); setError(null);
    try { const next = await access.client.enterInviteCode(code.trim()); setCode(''); set(false); access.accept(next); } catch (reason) { setError(inviteErrorText(reason)); } finally { setSaving(false); }
  };
  return <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={close}><SafeAreaProvider><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.dim}>
    <Pressable accessible={false} importantForAccessibility="no" style={styles.outside} onPress={close} />
    <View accessibilityViewIsModal style={styles.sheet}><SafeAreaView edges={['bottom']}>
      <Text accessibilityRole="header" style={styles.title}>填邀請碼，就能答題</Text>
      <Text style={styles.body}>可以問小組長。沒有也能讀經。</Text>
      <TextInput testID="invite-code-input" accessibilityLabel="邀請碼" placeholder="邀請碼" placeholderTextColor={theme.colors.muted} value={code} onChangeText={(text) => { setCode(text); setError(null); }} editable={!saving} autoCapitalize="none" autoCorrect={false} maxLength={40} returnKeyType="done" onSubmitEditing={() => { void submit(); }} style={styles.input} />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <Pressable testID="invite-code-submit" accessibilityRole="button" accessibilityState={{ disabled: !code.trim() || saving, busy: saving }} disabled={!code.trim() || saving} onPress={() => { void submit(); }} style={styles.big}><Text style={styles.bigText}>{saving ? '確認中…' : '送出'}</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={close} style={styles.link}><Text style={styles.linkText}>關閉</Text></Pressable>
    </SafeAreaView></View>
  </KeyboardAvoidingView></SafeAreaProvider></Modal>;
}

export function InviteRow({ text }: { text: string }) {
  return <Pressable testID="invite-bar" accessibilityRole="button" accessibilityLabel={text} onPress={askInvite} style={styles.row}><Text style={styles.rowText}>{text}</Text><Text style={styles.rowGo}>填 ›</Text></Pressable>;
}

/** 積分 without the code: no points to show, and reading still grows leaves. */
export function OwnBranch({ view, onExport }: { view: Pick<QuizPointsMonth, 'leaves'> | null; onExport: () => void }) {
  return <View style={styles.page}>
    <InviteRow text="填邀請碼，就能答題" />
    {view ? <View style={styles.card}>
      <View style={styles.head}><Text accessibilityRole="header" style={styles.cardTitle}>我的枝子</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="匯出讀經卡" hitSlop={8} onPress={onExport} style={styles.export}><Text style={styles.exportText}>匯出讀經卡</Text><MaterialCommunityIcons name="chevron-right" size={18} color={theme.colors.primaryText} /></Pressable></View>
      <BranchArt daysRead={view.leaves.mine} scores={NONE} />
      <Text style={styles.note}>{`葉子：讀經 ${view.leaves.mine} 天`}</Text>
    </View> : null}
  </View>;
}
const NONE: readonly number[] = [];

const styles = StyleSheet.create({
  dim: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(30,29,27,0.42)' }, outside: { flex: 1 },
  sheet: { backgroundColor: theme.colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, paddingTop: 22, paddingBottom: 14 },
  title: { color: theme.colors.ink, fontSize: 21, lineHeight: 28, fontWeight: '800' }, body: { color: theme.colors.muted, fontSize: 16, lineHeight: 24, marginTop: 6 },
  input: { marginTop: 14, minHeight: 50, borderWidth: 1, borderColor: theme.colors.borderStrong, borderRadius: 12, backgroundColor: theme.colors.surfaceMuted, color: theme.colors.ink, paddingHorizontal: 13, fontSize: 16 }, error: { color: theme.colors.danger, fontSize: 15, lineHeight: 21, marginTop: 6 },
  big: { marginTop: 12, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.primary }, bigText: { color: theme.colors.white, fontSize: 18, fontWeight: '800' },
  link: { minHeight: 48, alignItems: 'center', justifyContent: 'center' }, linkText: { color: theme.colors.primaryText, fontSize: 16, fontWeight: '700' },
  page: { flex: 1, backgroundColor: theme.colors.background, paddingHorizontal: 12, paddingTop: 8, gap: 8 },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderRadius: 14, backgroundColor: theme.colors.surface, padding: 14 }, rowText: { flex: 1, color: theme.colors.ink, fontSize: 17, fontWeight: '800' }, rowGo: { color: theme.colors.primaryText, fontSize: 16, fontWeight: '800' },
  card: { backgroundColor: theme.colors.surface, borderRadius: 14, paddingVertical: 8, paddingHorizontal: 12, gap: 4 }, head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, cardTitle: { color: theme.colors.primaryText, fontSize: 18, fontWeight: '800' },
  export: { minHeight: 32, flexDirection: 'row', alignItems: 'center' }, exportText: { color: theme.colors.primaryText, fontSize: 15, fontWeight: '800' }, note: { color: theme.colors.muted, fontSize: 13, lineHeight: 19 },
});
