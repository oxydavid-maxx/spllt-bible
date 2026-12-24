import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { theme } from './Theme';

/** 「‹ 我的帳戶」 (光佑 2026-12-24, 第十七版): the page's name is also the way back. */
export function PageHeader({ title, onBack, right }: { title: string; onBack: () => void; right?: ReactNode }) {
  return <View style={styles.bar}>
    <Pressable accessibilityRole="button" accessibilityLabel={`返回，${title}`} hitSlop={8} onPress={onBack} style={styles.back}><Text accessibilityRole="header" numberOfLines={1} style={styles.title}>{`‹ ${title}`}</Text></Pressable>
    {right}
  </View>;
}
const styles = StyleSheet.create({
  bar: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingLeft: 16, paddingRight: 14, backgroundColor: theme.colors.surface, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  back: { flexShrink: 1, minHeight: 48, justifyContent: 'center' }, title: { color: theme.colors.ink, fontSize: 20, lineHeight: 28, fontWeight: '800' },
});
