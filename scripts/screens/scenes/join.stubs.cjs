const signedIn = `const a = { status: 'signed-in', session: { memberId: 'me', sessionToken: 't' }, profile: { memberId: 'me', displayName: '王小明', avatarUrl: null }, profileStatus: 'ready', epoch: 1 };
  export const useAuthSnapshot = () => a, getAuthSnapshot = () => a;`;
const safeArea = `import React from 'react'; import { View } from 'react-native'; export const SafeAreaView = ({ edges, ...p }: any) => <View {...p} />, SafeAreaProvider = ({ children }: any) => children, useSafeAreaInsets = () => ({ top: 0, bottom: 0, left: 0, right: 0 });`;
module.exports = [
  [/services\/authSession$/, signedIn],
  [/\.\/accessStore$/, `const s = { client: { getJoinGroups: async () => null }, accept() {} }; export const useAccessSnapshot = () => ({ access: { quiz: true } }), useMemberAccess = () => s, useQuizClient = () => s.client;`],
  [/congregation\/congregationStore$/, `const v = { value: null, choose: async () => {} }; export const useCongregation = () => v;`],
  [/^react-native-safe-area-context$/, safeArea],
  [/^expo-router$/, 'export const router = { canDismiss: () => false, dismissAll() {}, replace() {} };'],
];
