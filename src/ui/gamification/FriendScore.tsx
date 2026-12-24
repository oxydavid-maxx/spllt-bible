import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { QuizFriend } from '../../domain/quiz';
import { theme } from '../Theme';
import { shortNumber } from './pointsBoardModel';
import { ClimbChart } from './ScoreCharts';

/** 點一個好友 (光佑 2026-12-24): the total and the line it makes; no single day. */
export function FriendScore({ friend, today }: { friend: QuizFriend | null; today: string }) {
  let total = 0;
  const climb = (friend?.trend ?? []).map((day) => ({ date: day.date, value: total += day.points }));
  return <ScrollView><View style={styles.card}>
    <Text style={styles.total}>{friend ? shortNumber(friend.points) : '…'}<Text style={styles.unit}> 分</Text></Text>
    {climb.length ? <ClimbChart climb={climb} today={today} unit="分" /> : <Text style={styles.empty}>{friend ? '還沒有答題的分數。' : '正在載入…'}</Text>}
  </View></ScrollView>;
}
const styles = StyleSheet.create({
  card: { backgroundColor: theme.colors.surface, borderRadius: theme.radius.card, padding: theme.spacing.md, gap: theme.spacing.xs },
  total: { color: theme.colors.primaryText, fontSize: 34, lineHeight: 42, fontWeight: '800' }, unit: { fontSize: 16 },
  empty: { color: theme.colors.muted, fontSize: 16, textAlign: 'center', paddingVertical: theme.spacing.xl },
});
