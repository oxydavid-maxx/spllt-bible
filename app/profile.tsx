import { ScrollView, StyleSheet } from 'react-native';
import { router, Stack } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CongregationSetting } from '../src/ui/congregation/CongregationSetting';
import { PageHeader } from '../src/ui/PageHeader';
import { NameSetting } from '../src/ui/quiz/NameSetting';
import { SmallGroupSetting } from '../src/ui/quiz/SmallGroupSetting';
import { useAccessSnapshot } from '../src/ui/quiz/accessStore';
import { SettingGroup } from '../src/ui/SettingRows';
import { theme } from '../src/ui/Theme';

/** 個人資料 (光佑 2026-12-24, 第十七版 f4): behind my own name on 我的帳戶. */
export default function ProfileScreen() {
  const { access } = useAccessSnapshot();
  return <><Stack.Screen options={{ headerShown: false }} /><SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={styles.page}>
    <PageHeader title="個人資料" onBack={() => { if (router.canGoBack()) router.back(); else router.replace('/account'); }} />
    <ScrollView style={styles.scroll} contentContainerStyle={styles.body}>
      <SettingGroup note={access.quiz ? '答題的表單會用這裡的名字和小組。名字六個月可以改一次。' : undefined}><NameSetting /><SmallGroupSetting /><CongregationSetting /></SettingGroup>
    </ScrollView>
  </SafeAreaView></>;
}

const styles = StyleSheet.create({ page: { flex: 1, backgroundColor: theme.colors.surface }, scroll: { backgroundColor: theme.colors.background }, body: { paddingHorizontal: 12, paddingVertical: 8 } });
