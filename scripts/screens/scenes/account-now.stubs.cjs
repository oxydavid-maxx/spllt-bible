module.exports = [
  [/services\/authSession$/, `const a = { status: 'signed-in', session: { memberId: 'me', sessionToken: 't' }, profile: { memberId: 'me', displayName: '王小明', avatarUrl: null }, profileStatus: 'ready', epoch: 1 };
    export const useAuthSnapshot = () => a, getAuthSnapshot = () => a, isCurrentAuthSession = () => true, registerAuthLifecycleListener = () => () => {}, clearAuthSession = () => {}, clearAuthSessionIfCurrent = () => {}, retryAuthProfile = async () => {};`],
  [/services\/reminderRuntime$/, `const r = { ready: true, error: null, saving: false, readingEnabled: true, meetingEnabled: false, readingTime: '06:30', meetingAdvanceMinutes: 30, remoteDeliveryStatus: 'unavailable', permission: 'granted' };
    export const getReminderRuntimeOwner = () => null, useReminderRuntimeSnapshot = () => r;`],
  [/quiz\/accessStore$|\.\/accessStore$/, `const c = { getIdentity: async () => ({ identity: { name: '王小明', group: '豐盛小組' }, groupOptions: ['豐盛小組'], stale: false, nameChangeFrom: null }) }, s = { access: { quiz: false, bulletin: true } };
    export const useAccessSnapshot = () => s, useQuizClient = () => c, useMemberAccess = () => ({ access: s.access, client: c });`],
  [/congregation\/congregationStore$|\.\/congregationStore$/, `const v = { value: 'youth', status: 'ready', change: async () => {}, save: async () => {} }; export const useCongregation = () => v, subscribeCongregation = () => () => {}, getCongregation = () => 'youth';`],
  [/GoogleLoginCard$/, 'export const GoogleLoginCard = () => null;'],
[/listenCompletionStores$/, `const v = { ready: true, preferences: { enabled: true }, saveError: false }; export const LISTEN_COMPLETION_AVAILABLE = true, listenCompletionPreferences = { getSnapshot: () => v, subscribe: () => () => {}, load: async () => {}, update: async () => {} };`],
];
