import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { QuizIdentitySetting } from '../../domain/quiz';
import { accountRowStyles } from '../congregation/CongregationLine';
import { ActionSheet } from '../gamification/ActionSheet';
import { theme } from '../Theme';
import { useAutoUpdateHold } from '../useAutoUpdateHold';
import { GroupPicker } from './GroupPicker';
import { useAccessSnapshot, useQuizClient } from './accessStore';
import { GROUP_SAVE_FAILED, groupRow } from './quizModel';

/**
 * 我的帳戶 → 「我的小組 應許」 and 「改」 (光佑 2026-12-13), right under 「我在青年聚會 (不是主堂)」 and looking the same.
 * The one place the small group is changed: the 答題 page and the 積分 page only show it. Only a member with 答題
 * sees the row. The list is the latest form's own; a saved group that is no longer on it says 「請重選」.
 * Choosing saves at once (the name written on the form stays) and closes the panel.
 */
export function SmallGroupSetting() {
  const { access } = useAccessSnapshot();
  const client = useQuizClient();
  const [setting, setSetting] = useState<QuizIdentitySetting | null>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const on = access.quiz && client !== null;
  const load = useCallback(() => {
    if (!on || !client) return;
    let current = true;
    void client.getIdentity().then((value) => { if (current) setSetting(value); }).catch(() => undefined);
    return () => { current = false; };
  }, [on, client]);
  useEffect(load, [load]);
  // The panel is open: a downloaded update waits for it.
  useAutoUpdateHold(open, '正在選小組');
  if (!on || !setting) return null;
  const row = groupRow(setting);
  const choose = async (group: string) => {
    if (!client || saving) return;
    setSaving(true); setFailed(false);
    try { setSetting(await client.saveGroup(group)); setOpen(false); } catch { setFailed(true); } finally { setSaving(false); }
  };
  return <View style={accountRowStyles.row}>
    <Text testID="account-small-group" accessibilityLabel={`我的小組 ${row.value}`} style={accountRowStyles.says}>
      {'我的小組 '}<Text style={row.warn ? styles.warn : accountRowStyles.not}>{row.value}</Text>
    </Text>
    <Pressable accessibilityRole="button" accessibilityLabel={`${row.action}我的小組`} hitSlop={4} onPress={() => { setFailed(false); setOpen(true); }} style={({ pressed }) => [accountRowStyles.change, pressed && accountRowStyles.changePressed]}>
      <Text style={accountRowStyles.changeText}>{row.action}</Text>
    </Pressable>
    {open ? <ActionSheet visible title="我的小組" onClose={() => { if (!saving) setOpen(false); }} dismissOnOutsideTap={!saving}>
      {/* A group that is no longer on the list is not offered as the current choice: a new one has to be picked. */}
      <GroupPicker value={setting.stale ? null : setting.identity.group} options={setting.groupOptions} onChange={(group) => { void choose(group); }} disabled={saving} startOpen />
      {failed ? <Text accessibilityRole="alert" style={styles.failed}>{GROUP_SAVE_FAILED}</Text> : null}
    </ActionSheet> : null}
  </View>;
}

const styles = StyleSheet.create({
  warn: { color: theme.colors.accent, fontWeight: '800' },
  failed: { color: theme.colors.danger, fontSize: theme.type.label.size, lineHeight: theme.type.label.line },
});
