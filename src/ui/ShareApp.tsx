import { useState } from 'react';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { ActionSheet } from './gamification/ActionSheet';
import { SettingRow } from './SettingRows';
import { theme } from './Theme';

/** One address for both kinds of phone: the page itself offers the App Store or the Android install. */
export const SHARE_URL = 'https://home.luminexhealthbiohack.com/public/jhuke-bible/';
export const SHARE_WORDS = `我每天用這個 App 讀聖經，也可以用聽的，一起來！\n${SHARE_URL}`;

/** 分享給朋友 (光佑 2026-12-25: 「我媽媽說要把這個 app 分享給別人」). */
export function ShareSheet({ onClose }: { onClose: () => void }) {
  // Loaded when it is opened: it comes with the camera, which the reader does not need to start.
  const { QrCode } = require('./gamification/FriendQrPanel') as typeof import('./gamification/FriendQrPanel');
  return <ActionSheet visible title="分享給朋友" onClose={onClose} dismissOnOutsideTap>
    <Text style={styles.note}>朋友在旁邊：請他用相機掃這個</Text>
    <View style={styles.code}><QrCode value={SHARE_URL} /></View>
    <Pressable accessibilityRole="button" onPress={() => { void Share.share({ message: SHARE_WORDS }).catch(() => undefined); }} style={styles.big}><Text style={styles.bigText}>用 LINE 或訊息傳給他</Text></Pressable>
    <Text style={styles.small}>iPhone、Android 都是同一個連結</Text>
  </ActionSheet>;
}
export function ShareRow() {
  const [open, setOpen] = useState(false);
  return <><SettingRow testID="share-app" icon="share-variant-outline" title="分享給朋友" detail="QR 或 LINE" onPress={() => setOpen(true)} />{open ? <ShareSheet onClose={() => setOpen(false)} /> : null}</>;
}
const styles = StyleSheet.create({
  note: { color: theme.colors.ink, fontSize: 16, lineHeight: 23, textAlign: 'center' },
  code: { alignSelf: 'center', padding: 14, borderRadius: 16, backgroundColor: '#FFFFFF' },
  big: { minHeight: 54, alignItems: 'center', justifyContent: 'center', borderRadius: 27, backgroundColor: theme.colors.primaryFill },
  bigText: { color: theme.colors.white, fontSize: 18, fontWeight: '800' },
  small: { color: theme.colors.muted, fontSize: 14, lineHeight: 20, textAlign: 'center' },
});
