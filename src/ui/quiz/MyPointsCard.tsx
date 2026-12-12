import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { theme } from '../Theme';
import type { QuizMonthSummary } from '../../domain/quiz';
import { useAccessSnapshot, useQuizClient } from './accessStore';

/**
 * 我的積分 on the 積分 page (光佑 2026-12-12, mock x5): 讀經積分 and 答題積分 are two numbers and are never added
 * together, so there is no total here. Reading stays one point a day; a day's quiz points are what the form gave.
 */
export function MyPointsNumbers({ summary }: { summary: QuizMonthSummary }) {
  const cells: Array<[string, string]> = [
    [String(summary.readingPoints), '讀經積分'],
    [String(summary.quizPoints), '答題積分'],
    [`${summary.quizDays}/${summary.formDays}`, '答題天數'],
  ];
  return <View style={styles.card} accessibilityLabel="我的積分">
    <Text accessibilityRole="header" style={styles.title}>{`我的積分 · ${Number(summary.month.slice(5, 7))} 月`}</Text>
    <View style={styles.row}>
      {cells.map(([value, label]) => <View key={label} style={styles.cell} accessible accessibilityLabel={`${label} ${value}`}>
        <Text style={styles.value}>{value}</Text>
        <Text style={styles.label}>{label}</Text>
      </View>)}
    </View>
    <Text style={styles.note}>兩個分數分開算；答題滿分看當天的表單</Text>
  </View>;
}

/** Reads the month when the page shows it and again whenever `refreshKey` changes (a completed reading, a return). */
export function MyPointsCard({ month, refreshKey }: { month: string; refreshKey: unknown }) {
  const client = useQuizClient();
  const { access } = useAccessSnapshot();
  const [summary, setSummary] = useState<QuizMonthSummary | null>(null);
  useEffect(() => {
    if (!client || !access.quiz) return;
    let active = true;
    void client.getMonthSummary(month).then((value) => { if (active) setSummary(value); }).catch(() => undefined);
    return () => { active = false; };
  }, [client, access.quiz, month, refreshKey]);
  return summary && summary.month === month ? <MyPointsNumbers summary={summary} /> : null;
}

const styles = StyleSheet.create({
  card: { backgroundColor: theme.colors.surface, borderRadius: theme.radius.card, padding: 14, gap: theme.spacing.sm },
  title: { color: theme.colors.ink, fontSize: theme.type.heading.size, lineHeight: theme.type.heading.line, fontWeight: '800' },
  row: { flexDirection: 'row', gap: theme.spacing.sm },
  cell: { flex: 1, alignItems: 'center', paddingVertical: theme.spacing.sm, borderRadius: theme.radius.chip, backgroundColor: theme.colors.background },
  value: { color: theme.colors.primary, fontSize: theme.type.metric.size, lineHeight: theme.type.metric.line, fontWeight: '700' },
  label: { color: theme.colors.muted, fontSize: theme.type.caption.size, lineHeight: theme.type.caption.line },
  note: { color: theme.colors.muted, fontSize: theme.type.micro.size, lineHeight: theme.type.micro.line },
});
