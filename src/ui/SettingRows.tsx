import type { ComponentProps, ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { BookGlyph, PenGlyph } from './devotion/glyphs';
import { theme } from './Theme';

/**
 * 我的帳戶 as approved (光佑 2026-12-24, 第十七版 f2–f5): a small heading over a white card, and in it one row per thing,
 * with its own picture on the left and a switch, a value or › on the right. Every settings page is built from these.
 */
export function SettingGroup({ title, note, children }: { title?: string; note?: string; children: ReactNode }) {
  return <View>
    {title ? <Text accessibilityRole="header" style={styles.heading}>{title}</Text> : null}
    {/* Each row draws the line above it; the first one's is out of sight, whichever rows there are. */}
    <View style={styles.card}><View style={styles.rows}>{children}</View></View>
    {note ? <Text style={styles.note}>{note}</Text> : null}
  </View>;
}

/** `bible`: the drawing the reader's own 完成 button has. */
type Icon = ComponentProps<typeof MaterialCommunityIcons>['name'] | 'bible' | 'pen';
const RowIcon = ({ name }: { name: Icon }) => name === 'bible' ? <BookGlyph completed={false} size={22} color={theme.colors.primaryText} /> : name === 'pen' ? <PenGlyph color={theme.colors.primaryText} /> : <MaterialCommunityIcons name={name} size={22} color={theme.colors.primaryText} />;
export function SettingRow({ icon, title, detail, value, right, onPress, label, hint, testID }: { icon?: Icon; title: string; detail?: string | null; value?: string; right?: ReactNode; onPress?: () => void; label?: string; hint?: string; testID?: string }) {
  const body = <>
    <View style={styles.icon}>{icon ? <RowIcon name={icon} /> : null}</View>
    <View style={styles.text}><Text style={styles.title}>{title}</Text>{detail ? <Text style={styles.detail}>{detail}</Text> : null}</View>
    {value ? <Text style={styles.value}>{value}</Text> : null}
    {right ?? (onPress ? <MaterialCommunityIcons name="chevron-right" size={22} color={theme.colors.primaryText} /> : null)}
  </>;
  return onPress
    ? <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label ?? (detail ? `${title}，${detail}` : title)} accessibilityHint={hint} onPress={onPress} android_ripple={{ color: theme.colors.primarySoft }} style={styles.row}>{body}</Pressable>
    : <View testID={testID} style={styles.row}>{body}</View>;
}

/** The whole row turns it on and off; the switch is drawn, so it looks the same on both kinds of phone. */
export function SettingSwitch({ icon, title, detail, on, onChange, hint, testID }: { icon?: Icon; title: string; detail?: string | null; on: boolean; onChange: (on: boolean) => void; hint?: string; testID?: string }) {
  return <Pressable testID={testID} accessibilityRole="switch" accessibilityLabel={title} accessibilityHint={hint} accessibilityState={{ checked: on }} onPress={() => onChange(!on)} style={styles.row}>
    <View style={styles.icon}>{icon ? <RowIcon name={icon} /> : null}</View>
    <View style={styles.text}><Text style={styles.title}>{title}</Text>{detail ? <Text style={styles.detail}>{detail}</Text> : null}</View>
    <View style={[styles.track, !on && styles.trackOff]}><View style={[styles.knob, on ? styles.knobOn : styles.knobOff]} /></View>
  </Pressable>;
}

const styles = StyleSheet.create({
  heading: { color: theme.colors.primaryText, fontSize: 14, lineHeight: 20, fontWeight: '800', paddingHorizontal: 4, paddingTop: 8, paddingBottom: 6 },
  card: { backgroundColor: theme.colors.surface, borderRadius: 14, overflow: 'hidden' }, rows: { marginTop: -1, paddingHorizontal: 14 },
  row: { minHeight: 57, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, borderTopWidth: 1, borderTopColor: theme.colors.border },
  icon: { width: 24, alignItems: 'center' }, text: { flex: 1 },
  title: { color: theme.colors.ink, fontSize: 16, lineHeight: 23, fontWeight: '700' }, detail: { color: theme.colors.muted, fontSize: 14, lineHeight: 19 },
  value: { color: theme.colors.muted, fontSize: 16 }, note: { color: theme.colors.muted, fontSize: 13, lineHeight: 19, paddingHorizontal: 6, paddingTop: 8 },
  track: { width: 48, height: 28, borderRadius: 14, backgroundColor: theme.colors.primaryFill }, trackOff: { backgroundColor: theme.colors.borderStrong },
  knob: { position: 'absolute', top: 3, width: 22, height: 22, borderRadius: 11, backgroundColor: theme.colors.white }, knobOn: { right: 3 }, knobOff: { left: 3 },
});
