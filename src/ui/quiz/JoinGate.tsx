import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import type { Congregation } from '../../services/devotionClient';
import { SIDE_NAME, SIDE_ORDER } from '../congregation/congregationCopy';
import { useCongregation } from '../congregation/congregationStore';
import { theme } from '../Theme';
import { useAutoUpdateHold } from '../useAutoUpdateHold';
import { useAuthSnapshot } from '../../services/authSession';
import { QuizApiError } from '../../services/quizClient';
import { groupLabel, SMALL_GROUPS } from '../../domain/quiz';
import { GroupPicker } from './GroupPicker';
import { useMemberAccess } from './accessStore';

/**
 * 加入竹科聖經 (光佑 2026-12-12, mock v1): the first screen of a new member. Name, small group, and the invitation
 * code if they have one. The code is optional and the words say so plainly: with it, the announcements and the
 * daily questions; without it, the reader now and the code whenever they get it. Nothing here presses anyone.
 */
export const JOIN_COPY = {
  title: '加入竹科靈糧堂聖經',
  subtitle: '填好就能開始每天讀經。',
  code: '沒有也能讀經；答題和公告要填。',
  start: '開始讀經',
} as const;

export function inviteErrorText(reason: unknown): string {
  const code = reason instanceof QuizApiError ? reason.code : '';
  if (code === 'INVITE_CODE_WRONG') return '邀請碼不太對，再看一次；沒有的話可以先留空。';
  if (code === 'INVITE_TRY_LATER') return '試了好幾次，等十分鐘再填；也可以先留空開始讀經。';
  return '沒有存到，請檢查網路後再按一次。';
}

export function JoinGate() {
  const auth = useAuthSnapshot();
  const access = useMemberAccess();
  const [name, setName] = useState<string | null>(null);
  const [group, setGroup] = useState<string | null>(null);
  const [side, setSide] = useState<Congregation | null>(null);
  const congregation = useCongregation();
  const [inviteCode, setInviteCode] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The same list as 我的帳戶 (光佑 2026-12-13): the built-in one at once, the latest form's when the server sends it.
  const [groupOptions, setGroupOptions] = useState<readonly string[]>(() => [...new Set(SMALL_GROUPS.map(groupLabel))]);
  const client = access.client;
  useEffect(() => {
    if (!client) return;
    let current = true;
    void client.getJoinGroups().then((groups) => { if (current && groups) setGroupOptions(groups); }).catch(() => undefined);
    return () => { current = false; };
  }, [client]);
  // What is typed here is not saved yet: a downloaded update waits.
  useAutoUpdateHold(true, '填加入資料');
  // The account's own name is offered; the member keeps it or types a nickname.
  const shownName = name ?? auth.profile?.displayName ?? '';
  const ready = shownName.trim().length > 0 && group !== null && side !== null;
  const start = async () => {
    if (!ready || saving || !access.client || side === null) return;
    setSaving(true); setError(null);
    try {
      const next = await access.client.join(shownName.trim(), group, inviteCode.trim());
      // Not kept: the one question is asked again by itself (CongregationGate).
      await congregation.choose(side).catch(() => undefined);
      access.accept(next);
      // 開始讀經 means the reader, wherever the member was.
      try { if (router.canDismiss()) router.dismissAll(); router.replace('/reader'); } catch { /* the tabs open on the reader anyway */ }
    } catch (reason) { setError(inviteErrorText(reason)); } finally { setSaving(false); }
  };
  return <Modal visible animationType="fade" onRequestClose={() => undefined}>
    <SafeAreaProvider><SafeAreaView style={styles.page}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text accessibilityRole="header" style={styles.title}>{JOIN_COPY.title}</Text>
          <Text style={styles.subtitle}>{JOIN_COPY.subtitle}</Text>
          <View style={styles.card}>
            <Text style={styles.label}>名字或暱稱</Text>
            <TextInput
              testID="join-name"
              accessibilityLabel="名字或暱稱"
              value={shownName}
              onChangeText={setName}
              editable={!saving}
              maxLength={40}
              style={styles.input}
            />
            <Text style={styles.label}>我的小組</Text>
            <GroupPicker value={group} options={groupOptions} onChange={setGroup} disabled={saving} />
            <Text style={styles.label}>我平常在哪裡聚會</Text>
            <View accessibilityRole="radiogroup" accessibilityLabel="我平常在哪裡聚會" style={styles.sides}>{SIDE_ORDER.map((value) => <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: side === value }} accessibilityLabel={SIDE_NAME[value]} disabled={saving} onPress={() => setSide(value)} style={[styles.side, side === value && styles.sideOn]}><Text style={[styles.sideText, side === value && styles.sideTextOn]}>{SIDE_NAME[value]}</Text></Pressable>)}</View>
            <Text style={styles.label}>邀請碼 <Text style={styles.optional}>(選填)</Text></Text>
            <TextInput
              testID="join-invite-code"
              accessibilityLabel="邀請碼，選填"
              value={inviteCode}
              onChangeText={(text) => { setInviteCode(text); setError(null); }}
              editable={!saving}
              placeholder="有的話填這裡"
              placeholderTextColor={theme.colors.muted}
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={40}
              style={styles.input}
            />
            <Text style={styles.withoutCode}>{JOIN_COPY.code}</Text>
          </View>
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          <Pressable
            testID="join-start"
            accessibilityRole="button"
            accessibilityLabel={JOIN_COPY.start}
            accessibilityHint={ready ? undefined : '先填名字，選小組和聚會的地方'}
            accessibilityState={{ disabled: !ready || saving, busy: saving }}
            disabled={!ready || saving}
            onPress={() => { void start(); }}
            style={[styles.start, (!ready || saving) && styles.startOff]}
          >
            <Text style={[styles.startText, (!ready || saving) && styles.startTextOff]}>{saving ? '儲存中…' : JOIN_COPY.start}</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView></SafeAreaProvider>
  </Modal>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  page: { flex: 1, backgroundColor: theme.colors.background },
  content: { flexGrow: 1, paddingHorizontal: theme.spacing.xl, paddingVertical: theme.spacing.xl },
  title: { marginTop: theme.spacing.sm, color: theme.colors.ink, fontSize: 24, lineHeight: 32, fontWeight: '800' },
  subtitle: { marginTop: theme.spacing.xxs, color: theme.colors.muted, fontSize: theme.type.label.size, lineHeight: theme.type.label.line },
  card: { marginTop: theme.spacing.lg, padding: theme.spacing.lg, gap: theme.spacing.sm, borderRadius: theme.radius.card, backgroundColor: theme.colors.surface },
  label: { marginTop: theme.spacing.xs, color: theme.colors.ink, fontSize: theme.type.label.size, fontWeight: '800' },
  optional: { color: theme.colors.muted, fontWeight: '400' },
  input: { minHeight: theme.control.cta, paddingHorizontal: theme.spacing.lg, borderRadius: theme.radius.button, borderWidth: theme.control.hairline, borderColor: theme.colors.borderStrong, backgroundColor: theme.colors.surfaceMuted, color: theme.colors.ink, fontSize: theme.type.heading.size },
  sides: { flexDirection: 'row', padding: 3, borderRadius: 14, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface }, side: { flex: 1, minHeight: 42, borderRadius: 11, alignItems: 'center', justifyContent: 'center' }, sideOn: { backgroundColor: theme.colors.primarySoft }, sideText: { color: theme.colors.muted, fontSize: 16, fontWeight: '700' }, sideTextOn: { color: theme.colors.primaryText, fontWeight: '800' },
  withoutCode: { marginTop: -theme.spacing.xs, color: theme.colors.muted, fontSize: theme.type.caption.size, lineHeight: theme.type.caption.line },
  error: { marginTop: theme.spacing.md, color: theme.colors.danger, fontSize: theme.type.label.size, lineHeight: theme.type.label.line },
  start: { marginTop: theme.spacing.xxl, minHeight: 54, alignItems: 'center', justifyContent: 'center', borderRadius: 27, backgroundColor: theme.colors.primary },
  startOff: { backgroundColor: theme.colors.border },
  startText: { color: theme.colors.white, fontSize: theme.type.title.size, fontWeight: '800' },
  startTextOff: { color: theme.colors.muted },
});
