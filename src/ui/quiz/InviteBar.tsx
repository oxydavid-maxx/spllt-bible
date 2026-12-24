import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActionSheet } from '../gamification/ActionSheet';
import { theme } from '../Theme';
import { useAutoUpdateHold } from '../useAutoUpdateHold';
import { inviteErrorText } from './JoinGate';
import { useMemberAccess } from './accessStore';

/**
 * A member reading without the invitation code (光佑 2026-12-12, mock v2, v3): the tab bar's place holds one line,
 * 「填邀請碼，就能看公告、每天答題 ›」. Tapping it asks for the code; once it is right the three other tabs appear.
 * It stands exactly where the tab bar stood (49 above the system inset), so the reader lays out as it always does.
 */
export const INVITE_BAR_HEIGHT = 49;

export function InviteBar({ hidden = false }: { hidden?: boolean }) {
  const insets = useSafeAreaInsets();
  const access = useMemberAccess();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A code being typed is not reloaded away by a downloaded update.
  useAutoUpdateHold(open && code.length > 0, '邀請碼還沒送出');
  const close = () => { if (!saving) { setOpen(false); setError(null); } };
  const submit = async () => {
    if (!code.trim() || saving || !access.client) return;
    setSaving(true); setError(null);
    try {
      const next = await access.client.enterInviteCode(code.trim());
      setOpen(false); setCode('');
      access.accept(next);
    } catch (reason) { setError(inviteErrorText(reason)); } finally { setSaving(false); }
  };
  return <>
    {hidden ? null : <Pressable
      testID="invite-bar"
      accessibilityRole="button"
      accessibilityLabel="填邀請碼，就能看公告、每天答題"
      accessibilityHint="沒有的話問你的小組長"
      onPress={() => setOpen(true)}
      style={[styles.bar, { height: INVITE_BAR_HEIGHT + insets.bottom, paddingBottom: insets.bottom }]}
    >
      <View style={styles.copy}>
        <Text style={styles.line} numberOfLines={1}>填邀請碼，就能看公告、每天答題</Text>
        <Text style={styles.note} numberOfLines={1}>沒有的話問你的小組長</Text>
      </View>
      <Text style={styles.chevron}>›</Text>
    </Pressable>}
    <ActionSheet visible={open} title="填邀請碼" onClose={close} dismissOnOutsideTap={!saving && !code}>
      <Text style={styles.sheetNote}>填了就能看教會公告、每天答題。</Text>
      <TextInput
        testID="invite-code-input"
        accessibilityLabel="邀請碼"
        value={code}
        onChangeText={(text) => { setCode(text); setError(null); }}
        editable={!saving}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={40}
        returnKeyType="done"
        onSubmitEditing={() => { void submit(); }}
        style={styles.input}
      />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <Pressable
        testID="invite-code-submit"
        accessibilityRole="button"
        accessibilityLabel="好了"
        accessibilityState={{ disabled: !code.trim() || saving, busy: saving }}
        disabled={!code.trim() || saving}
        onPress={() => { void submit(); }}
        style={[styles.submit, (!code.trim() || saving) && styles.submitOff]}
      >
        <Text style={[styles.submitText, (!code.trim() || saving) && styles.submitTextOff]}>{saving ? '確認中…' : '好了'}</Text>
      </Pressable>
      <Text style={styles.ask}>不知道邀請碼？問你的小組長就有。</Text>
    </ActionSheet>
  </>;
}

/**
 * A member who just signed in, and the server has not said what they see (the read failed four times). The three
 * tabs would only show refusals to a new member, so the reader stays and this line stands where the tab bar was.
 */
export function AccessRetryBar({ hidden = false }: { hidden?: boolean }) {
  const insets = useSafeAreaInsets();
  const access = useMemberAccess();
  if (hidden) return null;
  return <Pressable
    testID="access-retry-bar"
    accessibilityRole="button"
    accessibilityLabel="暫時讀不到你的帳號資料，再試一次"
    onPress={() => access.refresh()}
    style={[styles.bar, { height: INVITE_BAR_HEIGHT + insets.bottom, paddingBottom: insets.bottom }]}
  >
    <View style={styles.copy}>
      <Text style={styles.line} numberOfLines={1}>暫時讀不到你的帳號資料</Text>
      <Text style={styles.note} numberOfLines={1}>可以先讀經；點這裡再試一次</Text>
    </View>
    <Text style={styles.chevron}>›</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.xl, borderTopWidth: theme.control.hairline, borderTopColor: theme.colors.border, backgroundColor: theme.colors.surfaceMuted },
  copy: { flex: 1 },
  line: { color: theme.colors.primaryText, fontSize: theme.type.label.size, lineHeight: theme.type.label.line, fontWeight: '700' },
  note: { color: theme.colors.muted, fontSize: theme.type.micro.size, lineHeight: theme.type.micro.line },
  chevron: { color: theme.colors.primaryText, fontSize: 22, fontWeight: '700' },
  sheetNote: { color: theme.colors.muted, fontSize: theme.type.label.size, lineHeight: theme.type.label.line },
  input: { minHeight: theme.control.cta, paddingHorizontal: theme.spacing.lg, borderRadius: theme.radius.button, borderWidth: 2, borderColor: theme.colors.primary, backgroundColor: theme.colors.surfaceMuted, color: theme.colors.ink, fontSize: theme.type.title.size },
  error: { color: theme.colors.danger, fontSize: theme.type.label.size, lineHeight: theme.type.label.line },
  submit: { minHeight: theme.control.cta, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.button, backgroundColor: theme.colors.primary },
  submitOff: { backgroundColor: theme.colors.border },
  submitText: { color: theme.colors.white, fontSize: theme.type.heading.size, fontWeight: '800' },
  submitTextOff: { color: theme.colors.muted },
  ask: { textAlign: 'center', color: theme.colors.muted, fontSize: theme.type.caption.size, lineHeight: theme.type.caption.line, paddingVertical: theme.spacing.sm },
});
