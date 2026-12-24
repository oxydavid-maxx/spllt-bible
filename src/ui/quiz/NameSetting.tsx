import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { QuizIdentitySetting } from '../../domain/quiz';
import { accountRowStyles } from '../congregation/CongregationLine';
import { ActionSheet } from '../gamification/ActionSheet';
import { theme } from '../Theme';
import { useAutoUpdateHold } from '../useAutoUpdateHold';
import { useAccessSnapshot, useQuizClient } from './accessStore';
import { NAME_CHANGE_NOTE, nameTooSoon } from './quizModel';

/**
 * 我的帳戶 → 「我的名字 光佑」 and 「改」 (光佑 2026-12-14), next to 我的小組. The name the form and the app show.
 * Once in six months: the panel says so before saving, and after a change the row says from when it can change again.
 */
export function NameSetting() {
  const { access } = useAccessSnapshot();
  const client = useQuizClient();
  const [setting, setSetting] = useState<QuizIdentitySetting | null>(null);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 「存」 asks once more: a name is kept for six months (a typo can still be fixed the same day).
  const [confirming, setConfirming] = useState(false);
  const on = access.quiz && client !== null;
  const load = useCallback(() => {
    if (!on || !client) return;
    let current = true;
    void client.getIdentity().then((value) => { if (current) setSetting(value); }).catch(() => undefined);
    return () => { current = false; };
  }, [on, client]);
  useEffect(load, [load]);
  // Typing a name: a downloaded update waits for it.
  useAutoUpdateHold(open, '正在改名字');
  if (!on || !setting) return null;
  const locked = setting.nameChangeFrom ?? null;
  const save = async () => {
    if (!client || saving || !name.trim()) return;
    setSaving(true); setError(null);
    try { setSetting(await client.saveName(name.trim())); setOpen(false); } catch (failure) {
      if ((failure as { code?: unknown } | null)?.code === 'NAME_CHANGE_TOO_SOON') {
        // Changed on another phone meanwhile: read the day it may change again and say it.
        const fresh = await client.getIdentity().catch(() => null);
        if (fresh) setSetting(fresh);
        setError(nameTooSoon(fresh?.nameChangeFrom ?? null));
      } else setError('沒有存到，請再按一次');
      setConfirming(false);
    } finally { setSaving(false); }
  };
  return <View style={accountRowStyles.row}>
    <Text testID="account-name" accessibilityLabel={`我的名字 ${setting.identity.name}`} style={accountRowStyles.says}>
      {'我的名字 '}<Text style={accountRowStyles.not}>{setting.identity.name}</Text>
    </Text>
    {locked ? <Text style={styles.locked}>{nameTooSoon(locked)}</Text> : <Pressable accessibilityRole="button" accessibilityLabel="改我的名字" hitSlop={4} onPress={() => { setName(setting.identity.name); setError(null); setConfirming(false); setOpen(true); }} style={({ pressed }) => [accountRowStyles.change, pressed && accountRowStyles.changePressed]}>
      <Text style={accountRowStyles.changeText}>改</Text>
    </Pressable>}
    {open ? <ActionSheet visible title="我的名字" onClose={() => { if (!saving) setOpen(false); }} dismissOnOutsideTap={!saving}>
      <Text style={styles.note}>{NAME_CHANGE_NOTE}</Text>
      <TextInput testID="name-input" accessibilityLabel="名字或暱稱" value={name} onChangeText={(text) => { setName(text); setError(null); setConfirming(false); }} editable={!saving && !confirming} maxLength={40} returnKeyType="done" style={styles.input} />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {confirming ? <>
        <Text accessibilityRole="alert" style={styles.confirm}>{`改成「${name.trim()}」？改了六個月內不能再改。`}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="確定改名字" accessibilityState={{ busy: saving }} disabled={saving} onPress={() => { void save(); }} style={styles.submit}>
          <Text style={styles.submitText}>{saving ? '存檔中…' : '確定改'}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="再想想" disabled={saving} onPress={() => setConfirming(false)} style={styles.back}><Text style={styles.backText}>再想想</Text></Pressable>
      </> : <Pressable accessibilityRole="button" accessibilityLabel="存名字" accessibilityState={{ disabled: !name.trim() || name.trim() === setting.identity.name }} disabled={!name.trim() || name.trim() === setting.identity.name} onPress={() => setConfirming(true)} style={[styles.submit, (!name.trim() || name.trim() === setting.identity.name) && styles.submitOff]}>
        <Text style={[styles.submitText, (!name.trim() || name.trim() === setting.identity.name) && styles.submitTextOff]}>存</Text>
      </Pressable>}
    </ActionSheet> : null}
  </View>;
}

const styles = StyleSheet.create({
  locked: { color: theme.colors.muted, fontSize: theme.type.label.size, lineHeight: theme.type.label.line },
  note: { color: theme.colors.muted, fontSize: theme.type.label.size, lineHeight: theme.type.label.line },
  input: { minHeight: theme.control.cta, paddingHorizontal: theme.spacing.lg, borderRadius: theme.radius.button, borderWidth: 2, borderColor: theme.colors.primary, backgroundColor: theme.colors.surfaceMuted, color: theme.colors.ink, fontSize: theme.type.title.size },
  error: { color: theme.colors.danger, fontSize: theme.type.label.size, lineHeight: theme.type.label.line },
  submit: { minHeight: theme.control.cta, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.button, backgroundColor: theme.colors.primary },
  submitOff: { backgroundColor: theme.colors.border },
  submitText: { color: theme.colors.white, fontSize: theme.type.heading.size, fontWeight: '800' },
  submitTextOff: { color: theme.colors.muted },
  confirm: { color: theme.colors.ink, fontSize: theme.type.body.size, lineHeight: theme.type.body.line, fontWeight: '700' },
  back: { minHeight: theme.control.cta, alignItems: 'center', justifyContent: 'center' },
  backText: { color: theme.colors.primaryText, fontSize: theme.type.heading.size, fontWeight: '700' },
});
