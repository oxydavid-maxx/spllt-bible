import { router, Tabs, usePathname } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import type { ComponentRef, Ref } from 'react';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { theme } from '../../src/ui/Theme';
import { drawnText } from '../../src/ui/textSize';
import { useListsOpen } from '../../src/ui/gamification/listsOpen';
import { requestOpenFriendsList } from '../../src/services/friendPush';
import { ReadAnswerIcon } from '../../src/ui/quiz/ReadAnswerIcon';
import { AccountEntryButton } from '../../src/ui/AccountEntryButton';
import { taipeiDate } from '../../src/domain/gamificationV1';
import { useAuthSnapshot } from '../../src/services/authSession';
import { fixtureProfile } from '../../src/ui/fixtureProfile';
import { preserveReadingDateOnReturn, requestTodayReaderTabPress } from '../../src/ui/readingSession';
import { useReaderImmersionSnapshot } from '../../src/ui/readerImmersionState';
import { getReaderAudioSnapshot } from '../../src/services/readerAudioBridge';
import { useMemberAccess } from '../../src/ui/quiz/accessStore';
import { AccessRetryBar } from '../../src/ui/quiz/InviteBar';

export default function TabsLayout() {
  const listsOpen = useListsOpen();
  const readerImmersed = useReaderImmersionSnapshot();
  const auth = useAuthSnapshot();
  const memberId = auth.session?.memberId ?? (process.env.EXPO_PUBLIC_QINGMU_FIXTURE === 'true' ? fixtureProfile.memberId : null);
  const pathname = usePathname();
  // Reader is a hidden sibling route; keep its visible reading entry selected for users and screen readers.
  const readerRouteSelected = pathname === '/reader';
  const accountEntry = () => <AccountEntryButton />;
  // 答題 and the invitation code (光佑 2026-12-12). The server says which tabs this member has: four with 答題,
  // or the three there always were. Without the code the tabs are the same and 答題, 公告 and 積分 ask for it (InviteSheet).
  // A hidden tab is `href: null`, the same as the reader's own hidden routes.
  const { access, status } = useMemberAccess();
  // Just signed in and the server never said what this member sees: the reader, and a line to try again (accessStore).
  const withQuiz = access.quiz || access.joinState === 'reading';
  const unreadable = status === 'unreadable';
  const onlyReading = unreadable;
  const hiddenWhenReading = onlyReading ? { href: null } : {};
  return (
    <>
    <Tabs
      initialRouteName="today"
      screenListeners={({ route }) => ({
        tabPress: event => {
          if (event.defaultPrevented) return;
          if (route.name === 'today') {
            // Narration keeps playing on every tab (光佑 2026-09-28). While a chapter plays, 讀經 only
            // brings the Reader back to it: the Today-entry reset below would stop it and switch to the
            // day's first chapter. With nothing playing, the reset still applies.
            if (getReaderAudioSnapshot().state === 'playing' || (pathname !== '/reader' && preserveReadingDateOnReturn())) {
              event.preventDefault();
              if (pathname !== '/reader') router.replace('/reader');
              return;
            }
            requestTodayReaderTabPress(taipeiDate(), memberId, auth.epoch, pathname !== '/reader');
            return;
          }
        },
      })}
      screenOptions={{
        headerShown: true,
        headerTitleStyle: { fontSize: drawnText(20, 26), fontWeight: '800', color: theme.colors.ink },
        headerRight: accountEntry,
        tabBarActiveTintColor: theme.colors.primaryText,
        tabBarInactiveTintColor: theme.colors.muted,
        tabBarLabelStyle: { fontSize: drawnText(12, 14), // the bar's height is fixed
          fontWeight: '700' },
        // Without the code the invitation line below stands where the tab bar was.
        ...(onlyReading ? { tabBarStyle: { display: 'none' as const } } : {}),
      }}
    >
      <Tabs.Screen name="announcements" options={{ ...hiddenWhenReading, title: '公告', headerShown: false, tabBarAccessibilityLabel: '公告', tabBarIcon: ({ color, size }) => <MaterialCommunityIcons name="bullhorn-outline" color={color} size={size} /> }} />
      <Tabs.Screen name="today" options={{
        title: '讀經',
        headerShown: false,
        headerRight: accountEntry,
        tabBarAccessibilityLabel: '讀經入口',
        tabBarButton: ({ ref, accessibilityState, 'aria-selected': ariaSelected, ...buttonProps }) => {
          const logicalSelected = readerRouteSelected || Boolean(ariaSelected ?? accessibilityState?.selected);
          return (
            <Pressable
              {...buttonProps}
              ref={ref as Ref<ComponentRef<typeof Pressable>> | undefined}
              aria-selected={logicalSelected}
              accessibilityState={{ ...accessibilityState, selected: logicalSelected }}
            />
          );
        },
        tabBarLabel: ({ color }) => <Text style={{ color: readerRouteSelected ? theme.colors.primaryText : color, fontSize: drawnText(12, 14), fontWeight: '700' }}>{withQuiz ? '讀經答題' : '讀經'}</Text>,
        tabBarIcon: ({ color, size }) => withQuiz ? <ReadAnswerIcon color={readerRouteSelected ? theme.colors.primaryText : String(color)} size={size} /> : <MaterialCommunityIcons name="book-open-page-variant-outline" color={readerRouteSelected ? theme.colors.primaryText : color} size={size} />,
      }} />
      <Tabs.Screen name="progress" options={{ ...hiddenWhenReading, title: '積分', headerShown: !(access.quiz && listsOpen), ...(access.quiz ? { headerRight: () => <View style={{ flexDirection: 'row', alignItems: 'center' }}><Pressable accessibilityRole="button" accessibilityLabel="好友" onPress={requestOpenFriendsList} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}><MaterialCommunityIcons name="account-multiple-outline" size={27} color={theme.colors.primaryText} /></Pressable><AccountEntryButton /></View> } : {}), tabBarAccessibilityLabel: '積分', tabBarIcon: ({ color, size }) => <MaterialCommunityIcons name="chart-line" color={color} size={size} /> }} />
      {/* Over Reader the tab bar floats, so hiding it while immersed never resizes the scripture (a resize can jump it to the chapter top). */}
      <Tabs.Screen name="reader" options={{ href: null, title: '讀經閱讀器', headerShown: false, tabBarAccessibilityLabel: '讀經閱讀器', freezeOnBlur: false, tabBarStyle: readerImmersed || onlyReading ? { display: 'none' } : { position: 'absolute' } }} />
      <Tabs.Screen name="groups" options={{ href: null, title: '讀經', headerShown: false }} />
    </Tabs>
    {unreadable ? <AccessRetryBar hidden={readerImmersed} /> : null}
    </>
  );
}
