import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { OldNameRow } from '../../domain/quiz';
import { useQuizClient } from '../quiz/accessStore';
import { theme } from '../Theme';

/**
 * 改過名字的人 (光佑 2026-12-25), on 後台規則與文件, which is already unlocked: the name before and now, for the teachers' form; and
 * when LINE still had the one before after the change, 是 / 不是 the same person. Only 是 adds those days to them.
 */
export function OldNames() {
  const client = useQuizClient();
  const [names, setNames] = useState<OldNameRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  useEffect(() => { let current = true; void client?.getOldNames().then((rows) => { if (current) setNames(rows); }).catch(() => { if (current) setFailed(true); }); return () => { current = false; }; }, [client]);
  const decide = async (id: string, same: boolean) => { if (!client || saving) return; setSaving(id); setFailed(false); try { setNames(await client.decideOldName(id, same)); } catch { setFailed(true); } finally { setSaving(null); } };
  return <View style={styles.list}>
    {names === null && !failed ? <Text style={styles.note}>載入中…</Text> : null}
    {failed ? <Text accessibilityRole="alert" style={styles.note}>沒有讀到或沒有存到，請再試一次。</Text> : null}
    {names?.length === 0 ? <Text style={styles.note}>還沒有人改過名字。</Text> : null}
    {names?.map((row) => <View key={row.id} style={styles.row}>
      <Text style={styles.name}>{row.from === row.to ? `${row.to}（換過小組）` : `${row.from} → ${row.to}`}</Text>
      <Text style={styles.note}>{row.days === 0 ? row.group : `${row.group}・改了以後，LINE 還有 ${row.days} 天填以前的`}</Text>
      {row.days === 0 ? null : <View style={styles.answers}>{([[true, '是同一個人'], [false, '不是']] as const).map(([same, words]) => <Pressable key={words} accessibilityRole="radio" accessibilityLabel={`${row.from}，${words}`} accessibilityState={{ checked: row.decided === same, disabled: saving !== null }} disabled={saving !== null} onPress={() => { void decide(row.id, same); }} style={[styles.answer, row.decided === same && styles.answerOn]}><Text style={styles.answerText}>{words}</Text></Pressable>)}</View>}
    </View>)}
  </View>;
}
const styles = StyleSheet.create({
  list: { borderRadius: theme.radius.card, backgroundColor: theme.colors.surface, overflow: 'hidden' },
  row: { gap: theme.spacing.xs, paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm, borderBottomWidth: theme.control.hairline, borderBottomColor: theme.colors.border },
  name: { color: theme.colors.ink, fontSize: 16, lineHeight: 23, fontWeight: '700' },
  note: { color: theme.colors.muted, fontSize: 14, lineHeight: 20 },
  answers: { flexDirection: 'row', gap: theme.spacing.sm, paddingTop: theme.spacing.xs },
  answer: { minHeight: theme.control.tap, justifyContent: 'center', paddingHorizontal: theme.spacing.lg, borderRadius: theme.radius.button, borderWidth: theme.control.hairline, borderColor: theme.colors.borderStrong },
  answerOn: { borderColor: theme.colors.primary, backgroundColor: theme.colors.primarySoft },
  answerText: { color: theme.colors.ink, fontSize: 15, lineHeight: 22, fontWeight: '700' },
});
