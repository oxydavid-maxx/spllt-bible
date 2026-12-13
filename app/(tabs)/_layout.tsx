import { router, Tabs, usePathname } from 'expo-router';
import { Pressable, Text } from 'react-native';
import type { ComponentRef, Ref } from 'react';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { theme } from '../../src/ui/Theme';
import { AccountEntryButton } from '../../src/ui/AccountEntryButton';
import { taipeiDate } from '../../src/domain/gamificationV1';
import { useAuthSnapshot } from '../../src/services/authSession';
import { fixtureProfile } from '../../src/ui/fixtureProfile';
import { preserveReadingDateOnReturn, requestTodayReaderTabPress } from '../../src/ui/readingSession';
import { useReaderImmersionSnapshot } from '../../src/ui/readerImmersionState';
import { getReaderAudioSnapshot } from '../../src/services/readerAudioBridge';
import { readingOnly } from '../../src/domain/quiz';
import { useMemberAccess } from '../../src/ui/quiz/accessStore';
import { AccessRetryBar, InviteBar } from '../../src/ui/quiz/InviteBar';

export default function TabsLayout() {
  const readerImmersed = useReaderImmersionSnapshot();
  const auth = useAuthSnapshot();
  const memberId = auth.session?.memberId ?? (process.env.EXPO_PUBLIC_QINGMU_FIXTURE === 'true' ? fixtureProfile.memberId : null);
  const pathname = usePathname();
  // Reader is a hidden sibling route; keep its visible reading entry selected for users and screen readers.
  const readerRouteSelected = pathname === '/reader';
  const accountEntry = () => <AccountEntryButton />;
  // 答題 and the invitation code (光佑 2026-12-12). The server says which tabs this member has: four with 答題,
  // the three there always were, or the reader alone for a member without the code, whose tab bar is one line
  // asking for it. A hidden tab is `href: null`, the same as the reader's own hidden routes.
  const { access, waiting, status } = useMemberAccess();
  // Just signed in and the server never said what this member sees: the reader, and a line to try again (accessStore).
  const unreadable = status === 'unreadable';
  const onlyReading = unreadable || readingOnly(access);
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
        headerRight: accountEntry,
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.muted,
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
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
        tabBarLabel: ({ color }) => <Text style={{ color: readerRouteSelected ? theme.colors.primary : color, fontSize: 12, fontWeight: '600' }}>讀經</Text>,
        tabBarIcon: ({ color, size }) => <MaterialCommunityIcons name="book-open-page-variant-outline" color={readerRouteSelected ? theme.colors.primary : color} size={size} />,
      }} />
      {/* A small red dot while today's questions wait for an answer; the label says the same to a screen reader. */}
      <Tabs.Screen name="quiz" options={{
        ...(access.quiz ? {} : { href: null }),
        title: '答題',
        tabBarAccessibilityLabel: waiting ? '答題，今天還沒答' : '答題',
        tabBarBadge: waiting ? '' : undefined,
        tabBarBadgeStyle: { minWidth: 10, maxWidth: 10, height: 10, borderRadius: 5, backgroundColor: theme.colors.danger },
        tabBarIcon: ({ color, size }) => <MaterialCommunityIcons name="checkbox-marked-outline" color={color} size={size} />,
      }} />
      <Tabs.Screen name="progress" options={{ ...hiddenWhenReading, title: '積分', tabBarAccessibilityLabel: '積分', tabBarIcon: ({ color, size }) => <MaterialCommunityIcons name="chart-line" color={color} size={size} /> }} />
      {/* Over Reader the tab bar floats, so hiding it while immersed never resizes the scripture (a resize can jump it to the chapter top). */}
      <Tabs.Screen name="reader" options={{ href: null, title: '讀經閱讀器', headerShown: false, tabBarAccessibilityLabel: '讀經閱讀器', freezeOnBlur: false, tabBarStyle: readerImmersed || onlyReading ? { display: 'none' } : { position: 'absolute' } }} />
      <Tabs.Screen name="groups" options={{ href: null, title: '讀經', headerShown: false }} />
    </Tabs>
    {unreadable ? <AccessRetryBar hidden={readerImmersed} /> : onlyReading ? <InviteBar hidden={readerImmersed} /> : null}
    </>
  );
}
