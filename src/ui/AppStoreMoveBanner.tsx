import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { APP_STORE_MOVE_SNOOZE_KEY, APP_STORE_MOVE_SNOOZE_MS, APP_STORE_MOVE_TEXT, APP_STORE_URL, parseSnoozedUntil, shouldShowAppStoreMove } from '../services/appStoreMove';
import { detectIosInstallSource } from '../services/iosInstallSource';
import { theme } from './Theme';

/** Every banner on screen listens here, so 「3 天後再提醒」 on one page hides the other one too. */
const listeners = new Set<() => void>();

async function secureStore() {
  return import('expo-secure-store');
}

/** The 換裝 banner (src/services/appStoreMove.ts). Renders nothing on Android, App Store installs and the simulator. */
export function AppStoreMoveBanner({ platform }: { platform: string }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (platform !== 'ios') return undefined;
    let alive = true;
    const check = async () => {
      try {
        const [source, stored] = await Promise.all([
          detectIosInstallSource(),
          secureStore().then((store) => store.getItemAsync(APP_STORE_MOVE_SNOOZE_KEY)).catch(() => null),
        ]);
        if (alive) setVisible(shouldShowAppStoreMove(source, parseSnoozedUntil(stored), Date.now()));
      } catch {
        if (alive) setVisible(false);
      }
    };
    void check();
    listeners.add(check);
    return () => { alive = false; listeners.delete(check); };
  }, [platform]);
  if (!visible) return null;
  const snooze = () => {
    setVisible(false);
    void secureStore()
      .then((store) => store.setItemAsync(APP_STORE_MOVE_SNOOZE_KEY, String(Date.now() + APP_STORE_MOVE_SNOOZE_MS)))
      .catch(() => undefined)
      .finally(() => { for (const listener of listeners) void listener(); });
  };
  return <View style={styles.card} accessibilityLabel="換裝正式版">
    <Text style={styles.text}>{APP_STORE_MOVE_TEXT}</Text>
    <View style={styles.actions}>
      <Pressable accessibilityRole="button" accessibilityLabel="到 App Store 安裝" onPress={() => { void Linking.openURL(APP_STORE_URL).catch(() => undefined); }} style={styles.primary}>
        <Text style={styles.primaryText}>到 App Store 安裝</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="3 天後再提醒" onPress={snooze} style={styles.secondary}>
        <Text style={styles.secondaryText}>3 天後再提醒</Text>
      </Pressable>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  card: { gap: theme.spacing.xs, marginHorizontal: theme.spacing.md, marginBottom: theme.spacing.sm, borderRadius: theme.radius.card, backgroundColor: theme.colors.primarySoft, paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm },
  text: { color: theme.colors.ink, fontSize: theme.type.caption.size, lineHeight: theme.type.caption.line },
  actions: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md },
  primary: { minHeight: theme.control.tap, justifyContent: 'center', paddingHorizontal: theme.spacing.md, borderRadius: theme.radius.button, backgroundColor: theme.colors.primaryFill },
  primaryText: { color: theme.colors.white, fontSize: theme.type.label.size, fontWeight: '800' },
  secondary: { minHeight: theme.control.tap, justifyContent: 'center', paddingHorizontal: theme.spacing.xs },
  secondaryText: { color: theme.colors.primaryText, fontSize: theme.type.label.size, fontWeight: '700' },
});
