import { SWITCH_COLORS } from './switchColors';
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useAuthSnapshot } from '../services/authSession';
import { theme } from './Theme';
import { LISTEN_COMPLETION_AVAILABLE, listenCompletionPreferences } from './listenCompletionStores';

export const LISTEN_COMPLETION_TITLE = '朗讀聽完就算讀完';
export const LISTEN_COMPLETION_DETAIL = '從頭聽完今天每一章，就幫你完成讀經';

/**
 * 我的帳戶 → 「朗讀聽完就算讀完」 (光佑 2026-12-13, Q15750: on by default, can be turned off), the card under 提醒 and
 * drawn like it. For every member, not only those with 答題. Off: nothing is completed by listening.
 */
export function ListenCompletionSetting() {
  const auth = useAuthSnapshot();
  const memberId = auth.status === 'signed-in' ? auth.session?.memberId ?? null : null;
  const read = useCallback(() => listenCompletionPreferences.getSnapshot(memberId), [memberId]);
  const snapshot = useSyncExternalStore(listenCompletionPreferences.subscribe, read, read);
  useEffect(() => { if (LISTEN_COMPLETION_AVAILABLE && memberId) void listenCompletionPreferences.load(memberId); }, [memberId]);
  if (!LISTEN_COMPLETION_AVAILABLE || !memberId || !snapshot.ready) return null;
  const enabled = snapshot.preferences.enabled;
  const change = (next: boolean) => { void listenCompletionPreferences.update(memberId, next); };
  return <View accessibilityLabel={LISTEN_COMPLETION_TITLE} style={styles.card}>
    <Pressable style={styles.row} accessibilityRole="switch" accessibilityLabel={`${LISTEN_COMPLETION_TITLE}列`} accessibilityState={{ checked: enabled }} onPress={() => change(!enabled)}>
      <View style={styles.copy}><Text style={styles.label}>{LISTEN_COMPLETION_TITLE}</Text><Text style={styles.body}>{LISTEN_COMPLETION_DETAIL}</Text></View>
      <Switch {...SWITCH_COLORS} accessibilityLabel={LISTEN_COMPLETION_TITLE} value={enabled} onValueChange={change} />
    </Pressable>
    {snapshot.saveError ? <Text accessibilityRole="alert" style={styles.body}>沒有存到，請再按一次。</Text> : null}
  </View>;
}

// The 提醒 card's own card, row, label and body (ReminderSettings), so the two cards read as one list.
const styles = StyleSheet.create({
  card: { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderWidth: theme.control.hairline, borderRadius: theme.radius.card, paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm, gap: theme.spacing.xs },
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.md },
  copy: { flex: 1, gap: theme.spacing.xxs },
  label: { color: theme.colors.ink, fontSize: theme.type.body.size, lineHeight: theme.type.body.line, fontWeight: '700' },
  body: { color: theme.colors.muted, fontSize: theme.type.caption.size, lineHeight: theme.type.caption.line },
});
