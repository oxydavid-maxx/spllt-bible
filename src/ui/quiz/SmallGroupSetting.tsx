import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import type { QuizIdentitySetting } from '../../domain/quiz';
import { SettingRow } from '../SettingRows';
import { ActionSheet } from '../gamification/ActionSheet';
import { theme } from '../Theme';
import { useAutoUpdateHold } from '../useAutoUpdateHold';
import { GroupPicker } from './GroupPicker';
import { useAccessSnapshot, useQuizClient } from './accessStore';
import { GROUP_SAVE_FAILED, groupRow, takenLine } from './quizModel';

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
  const [failed, setFailed] = useState<string | null>(null);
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
    setSaving(true); setFailed(null);
    try { setSetting(await client.saveGroup(group)); setOpen(false); } catch (failure) { setFailed((failure as { code?: unknown } | null)?.code === 'NAME_TAKEN' ? takenLine(setting.identity.name, group) : GROUP_SAVE_FAILED); } finally { setSaving(false); }
  };
  return <>
    <SettingRow testID="account-small-group" icon="account-group-outline" title="小組" detail={row.value} label={`我的小組 ${row.value}，${row.action}`} onPress={() => { setFailed(null); setOpen(true); }} />
    {open ? <ActionSheet visible title="我的小組" onClose={() => { if (!saving) setOpen(false); }} dismissOnOutsideTap={!saving}>
      {/* A group that is no longer on the list is not offered as the current choice: a new one has to be picked. */}
      <GroupPicker value={setting.stale ? null : setting.identity.group} options={setting.groupOptions} onChange={(group) => { void choose(group); }} disabled={saving} startOpen />
      {failed ? <Text accessibilityRole="alert" style={styles.failed}>{failed}</Text> : null}
    </ActionSheet> : null}
  </>;
}

const styles = StyleSheet.create({
  failed: { color: theme.colors.danger, fontSize: theme.type.label.size, lineHeight: theme.type.label.line },
});
