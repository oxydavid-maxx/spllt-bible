module.exports = [
  [/services\/authSession$/, `const a = { status: 'signed-in', session: { memberId: 'me', sessionToken: 't' }, profile: { memberId: 'me', displayName: '王小明', avatarUrl: null }, profileStatus: 'ready', epoch: 1 };
    export const useAuthSnapshot = () => a, getAuthSnapshot = () => a, isCurrentAuthSession = () => true, registerAuthLifecycleListener = () => () => {}, clearAuthSession = () => {}, clearAuthSessionIfCurrent = () => {}, retryAuthProfile = async () => {};`],
  [/services\/reminderRuntime$/, `const r = { ready: true, error: null, saving: false, readingEnabled: true, meetingEnabled: false, readingTime: '06:30', meetingAdvanceMinutes: 30, remoteDeliveryStatus: 'unavailable', permission: 'granted' };
    export const getReminderRuntimeOwner = () => null, useReminderRuntimeSnapshot = () => r;`],
  [/quiz\/accessStore$|\.\/accessStore$/, `const c = { getJoinGroups: async () => null, getAnswerReminder: async () => true, saveAnswerReminder: async () => undefined, getPoints: async () => ({ group: '豐盛小組', points2026: 68 }), getIdentity: async () => ({ identity: { name: '王小明', group: '豐盛小組' }, groupOptions: ['豐盛小組'], stale: false, nameChangeFrom: null }) }, s = { access: { quiz: true, bulletin: true } };
    export const useAccessSnapshot = () => s, useQuizClient = () => c, useMemberAccess = () => ({ access: s.access, client: c });`],
  [/congregation\/congregationStore$|\.\/congregationStore$/, `const v = { value: 'main', status: 'ready', change: async () => {}, save: async () => {} }; export const useCongregation = () => v, subscribeCongregation = () => () => {}, getCongregation = () => 'youth';`],
  [/GoogleLoginCard$/, 'export const GoogleLoginCard = () => null;'],
[/listenCompletionStores$/, `const v = { ready: true, preferences: { enabled: true }, saveError: false }; export const LISTEN_COMPLETION_AVAILABLE = true, listenCompletionPreferences = { getSnapshot: () => v, subscribe: () => () => {}, load: async () => {}, update: async () => {} };`],
  [/services\/viewerCapabilities$/, `const v = { canViewAllScores: true }; export const useViewerCapabilities = () => v, readViewerCapabilities = async () => v;`],
  [/services\/gamificationApiClient$/, 'export class GamificationApiError extends Error {} export const createGamificationApiClient = () => ({});'],
  [/services\/friendPush$/, 'export const requestOpenFriendsList = () => {};'],
  [/^expo-router$/, 'export const router = { back() {}, push() {}, replace() {}, navigate() {}, canGoBack: () => true }, Stack = Object.assign(() => null, { Screen: () => null }), useFocusEffect = () => {};'],
  [/^react-native-safe-area-context$/, `import React from 'react'; import { View } from 'react-native'; export const SafeAreaView = ({ edges, ...p }: any) => <View {...p} />, SafeAreaProvider = ({ children }: any) => children, useSafeAreaInsets = () => ({ top: 0, bottom: 0, left: 0, right: 0 });`],
  [/^expo-application$/, 'export const nativeApplicationVersion = "0.5.35", nativeBuildVersion = "62";'],
  [/^expo-updates$/, 'export const isEmbeddedLaunch = true, updateId = null, createdAt = null, channel = "preview", isEnabled = false, UpdatesCheckAutomaticallyValue = {}, setUpdateRequestHeadersOverride = () => {};'],
];
