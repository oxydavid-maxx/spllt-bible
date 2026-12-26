import { Pressable, StyleSheet, Text, View } from 'react-native';
import { theme } from './Theme';

/** One white bar with the chosen side in the month's soft colour (光佑 2026-12-24, 第十七版 d3, h1): 積分 and 公告 share it. */
export function Segments<T extends string>({ label, items, value, onChange, small = false }: { label: string; items: ReadonlyArray<readonly [T, string]>; value: T; onChange: (value: T) => void; small?: boolean }) {
  return <View accessibilityRole="tablist" accessibilityLabel={label} style={[styles.switch, small && styles.switchSmall]}>{items.map(([key, name]) =>
    <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: value === key }} accessibilityLabel={name} hitSlop={small ? 8 : 5} onPress={() => onChange(key)} style={[styles.side, small && styles.sideSmall, value === key && styles.sideOn]}>
      <Text numberOfLines={1} style={[styles.sideText, small && styles.sideTextSmall, value === key && styles.sideTextOn]}>{name}</Text></Pressable>)}</View>;
}
const styles = StyleSheet.create({
  switch: { flexDirection: 'row', backgroundColor: theme.colors.surface, borderRadius: theme.radius.card, borderWidth: 1, borderColor: theme.colors.border, padding: 3 }, switchSmall: { borderRadius: 12, width: 142 },
  side: { flex: 1, minHeight: 37, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }, sideSmall: { minHeight: 28, borderRadius: 9 }, sideOn: { backgroundColor: theme.colors.primarySoft },
  sideText: { color: theme.colors.muted, fontSize: 17, fontWeight: '700' }, sideTextSmall: { fontSize: 14 }, sideTextOn: { color: theme.colors.primaryText, fontWeight: '800' },
});
