import { StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LookChoices } from '../src/ui/LookPage';
import { PageHeader } from '../src/ui/PageHeader';
import { theme } from '../src/ui/Theme';

/** 外觀 (光佑 2026-12-26): it changes the whole app, so it is on 我的帳戶; the reader's ⋯ keeps its way in. */
export default function LookScreen() {
  return <><Stack.Screen options={{ headerShown: false }} /><SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={styles.page}>
    <PageHeader title="外觀" onBack={() => { if (router.canGoBack()) router.back(); else router.replace('/account'); }} />
    <View style={styles.body}><LookChoices /></View>
  </SafeAreaView></>;
}

const styles = StyleSheet.create({ page: { flex: 1, backgroundColor: theme.colors.surface }, body: { flex: 1, paddingTop: 8 } });
