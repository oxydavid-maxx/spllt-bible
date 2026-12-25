const account = require('./account.stubs.cjs'), plan = require('./plan.stubs.cjs');
// The first match wins: the plan's own server and storage, then what 我的帳戶 needs.
module.exports = [...plan.filter(([filter]) => /mobileDatabase|apiClient/.test(String(filter))),
  [/ChapterAudioControls$/, `import React from 'react'; import { View } from 'react-native'; import { theme } from '@app/src/ui/Theme'; import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'; export const ChapterAudioAutoplayNotice = () => null, ChapterAudioAutoplayToggle = () => null, ChapterAudioControls = React.forwardRef(() => <View style={{ width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.primaryFill }}><MaterialCommunityIcons name="play" size={28} color="#fff" /></View>);`],
  [/services\/authSession$/, `${account.find(([filter]) => /authSession/.test(String(filter)))[1]}
    export const beginAuthSessionAttempt = () => ({}), configureAuthSessionTransport = () => {}, finishAuthSessionAttempt = () => {}, persistEstablishedAuthSession = async () => {};`],
  [/services\/gamificationApiClient$/, 'export const createGamificationApiClient = () => ({}); export class GamificationApiError extends Error {}'],
  [/^expo-web-browser$/, 'export const maybeCompleteAuthSession = () => {}, openBrowserAsync = async () => ({ type: "cancel" });'],
  [/^expo-auth-session\/providers\/google$/, 'export const useIdTokenAuthRequest = () => [{}, null, async () => ({})], useAuthRequest = useIdTokenAuthRequest;'],
  // Google's own page is Google's; only the app's bar, strip and button around it are ours.
  [/^@expo\/dom-webview$/, `import React from 'react'; import { Text, View } from 'react-native'; export const DomWebView = ({ onMessage }: any) => { React.useEffect(() => { setTimeout(() => onMessage({ nativeEvent: { data: 'qingmu:ready' } }), 200); }, []); return <View style={{ flex: 1, backgroundColor: '#EDE7F6', alignItems: 'center', justifyContent: 'center' }}><Text>教會的表單 (Google 的頁)</Text></View>; };`],
  // 登入 is drawn with its real buttons.
  ...account.filter(([filter]) => !/GoogleLoginCard/.test(String(filter)))];
