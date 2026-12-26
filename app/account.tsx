import { ScrollView, StyleSheet } from 'react-native';
import { router, Stack } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AccountSurface } from '../src/ui/accountSurfaceComponent';
import { AdminSection } from '../src/ui/admin/AdminSection';
import { LISTEN_COMPLETION_AVAILABLE } from '../src/ui/listenCompletionStores';
import { ListenCompletionSetting } from '../src/ui/ListenCompletionSetting';
import { PageHeader } from '../src/ui/PageHeader';
import { SettingGroup, SettingRow } from '../src/ui/SettingRows';
import { AnswerReminderSetting } from '../src/ui/quiz/AnswerReminderSetting';
import { SIDE_NAME } from '../src/ui/congregation/congregationCopy';
import { useCongregation } from '../src/ui/congregation/congregationStore';
import { useOwnQuizFacts } from '../src/ui/quiz/useOwnQuizFacts';
import { ShareRow } from '../src/ui/ShareApp';
import { theme } from '../src/ui/Theme';
import { ThanksSection, useFallHere } from '../src/ui/thanks/ThanksSection';
import { tierOf, useThanks } from '../src/ui/thanks/thanks2026';
import { taipeiDate } from '../src/domain/gamificationV1';
import { useAuthSnapshot } from '../src/services/authSession';

export default function AccountScreen() {
  const side = useCongregation().value;
  const { group, points2026 } = useOwnQuizFacts();
  const { fall, petals } = useFallHere(), memberId = useAuthSnapshot().session?.memberId;
  // The thank-you above says the same number.
  const thanked = tierOf(useThanks(memberId), taipeiDate()) !== null;
  const subtitle = [group, side ? SIDE_NAME[side] : null].filter(Boolean).join('・') || null;
  // The app draws under the system bars (edge to edge) and this page has its own header and no tab bar, so all edges are kept.
  return <><Stack.Screen options={{ headerShown: false }} /><SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={styles.page}>
    <PageHeader title="我的帳戶" onBack={() => { if (router.canGoBack()) router.back(); else router.replace('/reader'); }} />
    <ScrollView style={styles.scroll} contentContainerStyle={{ flexGrow: 1 }}><AccountSurface
      subtitle={subtitle}
      thanks={<ThanksSection memberId={memberId} onFall={fall} />}
      onOpenProfile={() => router.push('/profile')}
      answerReminder={<AnswerReminderSetting />}
      others={<SettingGroup title="其他">
        <SettingRow testID="look" icon="palette-outline" title="外觀" detail="字的大小、背景、夜間模式" onPress={() => router.push('/look')} />
        <ShareRow />
        <ListenCompletionSetting />
        {points2026 === null || thanked ? null : <SettingRow icon="history" title="2026 年的積分" value={`${points2026} 分`} />}
      </SettingGroup>}
      adminEntry={<AdminSection />}
    /></ScrollView>
    {petals}
  </SafeAreaView></>;
}

const styles = StyleSheet.create({ page: { flex: 1, backgroundColor: theme.colors.surface }, scroll: { backgroundColor: theme.colors.background } });
