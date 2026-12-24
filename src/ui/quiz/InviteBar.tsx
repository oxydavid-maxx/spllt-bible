import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '../Theme';
import { useMemberAccess } from './accessStore';

/** The tab bar's own height without the system inset. */
const INVITE_BAR_HEIGHT = 49;

/**
 * A member who just signed in, and the server has not said what they see (the read failed four times). The three
 * tabs would only show refusals to a new member, so the reader stays and this line stands where the tab bar was.
 */
export function AccessRetryBar({ hidden = false }: { hidden?: boolean }) {
  const insets = useSafeAreaInsets();
  const access = useMemberAccess();
  if (hidden) return null;
  return <Pressable
    testID="access-retry-bar"
    accessibilityRole="button"
    accessibilityLabel="暫時讀不到你的帳號資料，再試一次"
    onPress={() => access.refresh()}
    style={[styles.bar, { height: INVITE_BAR_HEIGHT + insets.bottom, paddingBottom: insets.bottom }]}
  >
    <View style={styles.copy}>
      <Text style={styles.line} numberOfLines={1}>暫時讀不到你的帳號資料</Text>
      <Text style={styles.note} numberOfLines={1}>可以先讀經；點這裡再試一次</Text>
    </View>
    <Text style={styles.chevron}>›</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.xl, borderTopWidth: theme.control.hairline, borderTopColor: theme.colors.border, backgroundColor: theme.colors.surfaceMuted },
  copy: { flex: 1 },
  line: { color: theme.colors.primaryText, fontSize: theme.type.label.size, lineHeight: theme.type.label.line, fontWeight: '700' },
  note: { color: theme.colors.muted, fontSize: theme.type.micro.size, lineHeight: theme.type.micro.line },
  chevron: { color: theme.colors.primaryText, fontSize: 22, fontWeight: '700' },
});
