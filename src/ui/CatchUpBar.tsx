import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatReadingDateLabel } from './ReadingDateNavigator';
import { theme } from './Theme';

export const CATCH_UP_BAR = 40;
/** On an earlier day (光佑 2026-12-24): which day this is, the way back to today, and to 還沒做的 when the day came from there. */
export function CatchUpBar({ date, onToday, onList }: { date: string; onToday: () => void; onList?: () => void }) {
  return <View style={styles.bar}>
    <Text numberOfLines={1} style={styles.day}>{`補 ${formatReadingDateLabel(date)}`}</Text>
    {onList ? <Pressable accessibilityRole="button" onPress={onList} style={styles.link}><Text style={styles.linkText}>還沒做的 ›</Text></Pressable> : null}
    <Pressable accessibilityRole="button" onPress={onToday} style={styles.link}><Text style={styles.linkText}>回到今天 ›</Text></Pressable>
  </View>;
}
const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.accentSoft, paddingLeft: theme.spacing.lg, paddingRight: theme.spacing.xs },
  day: { flex: 1, color: theme.colors.accent, fontSize: 15, fontWeight: '700' },
  link: { height: CATCH_UP_BAR, justifyContent: 'center', paddingHorizontal: theme.spacing.sm }, linkText: { color: theme.colors.accent, fontSize: 15, fontWeight: '700' },
});
