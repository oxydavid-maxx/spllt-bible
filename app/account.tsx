import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AccountSurface } from '../src/ui/accountSurfaceComponent';
import { AdminSection } from '../src/ui/admin/AdminSection';
import { ListenCompletionSetting } from '../src/ui/ListenCompletionSetting';
import { NameSetting } from '../src/ui/quiz/NameSetting';
import { SmallGroupSetting } from '../src/ui/quiz/SmallGroupSetting';
import { SIDE_NAME } from '../src/ui/congregation/congregationCopy';
import { useCongregation } from '../src/ui/congregation/congregationStore';
import { useOwnQuizFacts } from '../src/ui/quiz/useOwnQuizFacts';
import { theme } from '../src/ui/Theme';

export default function AccountScreen() {
  const side = useCongregation().value;
  const { group, points2026 } = useOwnQuizFacts();
  const subtitle = [group, side ? SIDE_NAME[side] : null].filter(Boolean).join('・') || null;
  // The app draws under the system navigation bar (edge to edge) and this page has no tab bar to absorb
  // it, so the bottom edge stays in the safe area; the header already covers the top.
  // Minimal hides the visual title; an explicit back title also keeps the internal (tabs) name out of VoiceOver/XCUITest.
  return <><Stack.Screen options={{ title: '我的帳戶', headerShown: true, headerBackButtonDisplayMode: 'minimal', headerBackTitle: '返回' }} /><SafeAreaView edges={['bottom', 'left', 'right']} style={styles.page}><ScrollView contentContainerStyle={{ flexGrow: 1 }}><AccountSurface adminEntry={<AdminSection />} subtitle={subtitle} afterReminders={<><ListenCompletionSetting />{points2026 === null ? null : <View accessible accessibilityLabel={`2026 年的積分 ${points2026} 分`} style={styles.past}><Text style={styles.pastText}>2026 年的積分</Text><Text style={styles.pastValue}>{`${points2026} 分`}</Text></View>}</>} afterCongregation={<><SmallGroupSetting /><NameSetting /></>} /></ScrollView></SafeAreaView></>;
}

const styles = StyleSheet.create({
  past: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderWidth: theme.control.hairline, borderRadius: theme.radius.card, paddingHorizontal: theme.spacing.md },
  pastText: { color: theme.colors.ink, fontSize: theme.type.body.size, fontWeight: '700' }, pastValue: { color: theme.colors.muted, fontSize: 16 },
  page: { flex: 1, backgroundColor: theme.colors.background },
});
