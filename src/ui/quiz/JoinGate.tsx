import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { PanelModal } from '../PanelModal';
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
import { ChoiceSheet } from '../ChoiceSheet';
import { clearAuthSession } from '../../services/authSession';
import { takenChoice, tellApart } from './quizModel';

/**
 * 加入竹科聖經 (光佑 2026-12-12, mock v1): the first screen of a new member: name, small group and where they gather.
 * No invitation code is asked for now (光佑 2026-12-25「邀請碼就先不處理好了，大家下載就可以用」): docs/features/quiz.md.
 */
export const JOIN_COPY = {
  title: '加入竹科靈糧堂聖經',
  subtitle: '填好就能開始每天讀經。',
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
  const [checking, setChecking] = useState<'own' | 'taken' | null>(null);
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
    if (!ready || saving || !access.client ) return;
    setSaving(true); setError(null);
    try {
      const next = await access.client.join(shownName.trim(), group, '');
      // Not kept: the one question is asked again by itself (CongregationGate).
      await congregation.choose(side).catch(() => undefined);
      access.accept(next);
      // 開始讀經 means the reader, wherever the member was.
      try { if (router.canDismiss()) router.dismissAll(); router.replace('/reader'); } catch { /* the tabs open on the reader anyway */ }
    } catch (reason) { if (reason instanceof QuizApiError && reason.code === 'NAME_TAKEN') setChecking('taken'); else setError(inviteErrorText(reason)); } finally { setSaving(false); }
  };
  return <PanelModal visible animationType="fade" onRequestClose={() => undefined}>
    <SafeAreaProvider><SafeAreaView style={styles.page}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text accessibilityRole="header" style={styles.title}>{JOIN_COPY.title}</Text>
          <Text style={styles.subtitle}>{JOIN_COPY.subtitle}</Text>
          <View style={styles.card}>
            <Text style={styles.label}>真實姓名</Text>
            <TextInput
              testID="join-name"
              accessibilityLabel="真實姓名"
              value={shownName}
              onChangeText={setName}
              editable={!saving}
              maxLength={40}
              style={styles.input}
            />
            <Text style={styles.why}>讀經登記、答題分數都用這個名字，請寫本名。</Text>
            <Text style={styles.label}>我的小組</Text>
            <GroupPicker value={group} options={groupOptions} onChange={setGroup} disabled={saving} />
            <Text style={styles.label}>我平常在哪裡聚會</Text>
            <View accessibilityRole="radiogroup" accessibilityLabel="我平常在哪裡聚會" style={styles.sides}>{SIDE_ORDER.map((value) => <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: side === value }} accessibilityLabel={SIDE_NAME[value]} disabled={saving} onPress={() => setSide(value)} style={[styles.side, side === value && styles.sideOn]}><Text style={[styles.sideText, side === value && styles.sideTextOn]}>{SIDE_NAME[value]}</Text></Pressable>)}</View>
          </View>
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          <Pressable
            testID="join-start"
            accessibilityRole="button"
            accessibilityLabel={JOIN_COPY.start}
            accessibilityHint={ready ? undefined : '先填名字，選小組和聚會的地方'}
            accessibilityState={{ disabled: !ready || saving, busy: saving }}
            disabled={!ready || saving}
            onPress={() => { setChecking('own'); }}
            style={[styles.start, (!ready || saving) && styles.startOff]}
          >
            <Text style={[styles.startText, (!ready || saving) && styles.startTextOff]}>{saving ? '儲存中…' : JOIN_COPY.start}</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
      {checking === 'own' ? <ChoiceSheet choice={{ title: `${shownName.trim()}・${group ? groupLabel(group) : ''}`, body: '這是你的真實姓名嗎？之後的讀經和分數都記在這個名字下面。', primary: '對，開始讀經', onPrimary: () => { void start(); }, secondary: '回去改' }} onClose={() => setChecking(null)} /> : null}
      {checking === 'taken' ? <ChoiceSheet choice={takenChoice(shownName.trim(), group ? groupLabel(group) : null, () => { clearAuthSession(); }, () => setError(tellApart(shownName.trim())))} onClose={() => setChecking(null)} /> : null}
    </SafeAreaView></SafeAreaProvider>
  </PanelModal>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  page: { flex: 1, backgroundColor: theme.colors.background },
  content: { flexGrow: 1, paddingHorizontal: theme.spacing.xl, paddingVertical: theme.spacing.xl },
  title: { marginTop: theme.spacing.sm, color: theme.colors.ink, fontSize: 24, lineHeight: 32, fontWeight: '800' },
  subtitle: { marginTop: theme.spacing.xxs, color: theme.colors.muted, fontSize: theme.type.label.size, lineHeight: theme.type.label.line },
  card: { marginTop: theme.spacing.lg, paddingHorizontal: theme.spacing.lg, paddingTop: 11, paddingBottom: 18, gap: 5, borderRadius: theme.radius.card, backgroundColor: theme.colors.surface },
  label: { marginTop: 5, color: theme.colors.ink, fontSize: theme.type.label.size, lineHeight: 19, fontWeight: '800' },
  why: { color: theme.colors.muted, fontSize: 14, lineHeight: 20 },
  optional: { color: theme.colors.muted, fontWeight: '400' },
  input: { minHeight: theme.control.cta, paddingHorizontal: theme.spacing.lg, borderRadius: theme.radius.button, borderWidth: theme.control.hairline, borderColor: theme.colors.borderStrong, backgroundColor: theme.colors.surfaceMuted, color: theme.colors.ink, fontSize: theme.type.heading.size },
  sides: { flexDirection: 'row', padding: 3, borderRadius: 14, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface }, side: { flex: 1, minHeight: 42, borderRadius: 11, alignItems: 'center', justifyContent: 'center' }, sideOn: { backgroundColor: theme.colors.primarySoft }, sideText: { color: theme.colors.muted, fontSize: 16, fontWeight: '700' }, sideTextOn: { color: theme.colors.primaryText, fontWeight: '800' },
  withoutCode: { marginTop: 2, color: theme.colors.muted, fontSize: theme.type.caption.size, lineHeight: theme.type.caption.line },
  error: { marginTop: theme.spacing.md, color: theme.colors.danger, fontSize: theme.type.label.size, lineHeight: theme.type.label.line },
  start: { marginTop: 20, minHeight: 54, alignItems: 'center', justifyContent: 'center', borderRadius: 27, backgroundColor: theme.colors.primaryFill },
  startOff: { backgroundColor: theme.colors.border },
  startText: { color: theme.colors.white, fontSize: 18, fontWeight: '800' },
  startTextOff: { color: theme.colors.muted },
});
