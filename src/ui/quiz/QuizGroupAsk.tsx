import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import type { QuizIdentitySetting } from '../../domain/quiz';
import { ActionSheet } from '../gamification/ActionSheet';
import { theme } from '../Theme';
import { useAutoUpdateHold } from '../useAutoUpdateHold';
import { GroupPicker } from './GroupPicker';
import { GROUP_SAVE_FAILED } from './quizModel';
import type { DayQuiz } from './useDayQuiz';

/**
 * The first 答題 of a member who has not chosen a small group: choose it once and the form opens by itself, filled in.
 * Without it the form cannot be filled in and the points cannot find the answer. Changed later on 我的帳戶.
 */
export function QuizGroupAsk({ quiz }: { quiz: Pick<DayQuiz, 'ask' | 'answerAsk'> }) {
  const { ask, answerAsk } = quiz;
  const [setting, setSetting] = useState<QuizIdentitySetting | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const client = ask?.client ?? null;
  useEffect(() => {
    setSetting(null); setFailed(false); setSaving(false);
    if (!client) return;
    let current = true;
    client.getIdentity().then((value) => { if (current) setSetting(value); }, () => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [client]);
  useAutoUpdateHold(ask !== null, '正在選小組');
  if (!ask) return null;
  const choose = async (group: string) => {
    if (saving) return;
    setSaving(true); setFailed(false);
    try { await ask.client.saveGroup(group); answerAsk(true); } catch { setFailed(true); setSaving(false); }
  };
  return <ActionSheet visible title="先選你的小組" onClose={() => { if (!saving) answerAsk(false); }} dismissOnOutsideTap={!saving}>
    <Text style={styles.why}>只要選這一次，之後表單都會先填好。</Text>
    {setting ? <GroupPicker value={null} options={setting.groupOptions} onChange={(group) => { void choose(group); }} disabled={saving} startOpen /> : null}
    {failed ? <Text accessibilityRole="alert" style={styles.failed}>{setting ? GROUP_SAVE_FAILED : '沒有連上，請檢查網路再試一次。'}</Text> : null}
  </ActionSheet>;
}

const styles = StyleSheet.create({
  why: { color: theme.colors.muted, fontSize: theme.type.body.size, lineHeight: theme.type.body.line },
  failed: { color: theme.colors.danger, fontSize: theme.type.label.size, lineHeight: theme.type.label.line },
});
