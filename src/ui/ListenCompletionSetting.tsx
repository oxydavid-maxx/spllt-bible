import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { Text } from 'react-native';
import { SettingSwitch } from './SettingRows';
import { useAuthSnapshot } from '../services/authSession';
import { theme } from './Theme';
import { LISTEN_COMPLETION_AVAILABLE, listenCompletionPreferences } from './listenCompletionStores';

export const LISTEN_COMPLETION_TITLE = '朗讀聽完就算讀完';
export const LISTEN_COMPLETION_DETAIL = '從頭聽完今天每一章';

/**
 * 我的帳戶 → 「朗讀聽完就算讀完」 (光佑 2026-12-13, Q15750: on by default, can be turned off), the card under 提醒 and
 * drawn like it. For every member, not only those with 答題. Off: nothing is completed by listening.
 */
export function ListenCompletionSetting() {
  const auth = useAuthSnapshot();
  const memberId = auth.status === 'signed-in' ? auth.session?.memberId ?? null : null;
  const read = useCallback(() => listenCompletionPreferences.getSnapshot(memberId), [memberId]);
  const snapshot = useSyncExternalStore(listenCompletionPreferences.subscribe, read, read);
  useEffect(() => { if (LISTEN_COMPLETION_AVAILABLE && memberId) void listenCompletionPreferences.load(memberId); }, [memberId]);
  if (!LISTEN_COMPLETION_AVAILABLE || !memberId || !snapshot.ready) return null;
  const enabled = snapshot.preferences.enabled;
  const change = (next: boolean) => { void listenCompletionPreferences.update(memberId, next); };
  return <>
    <SettingSwitch icon="volume-high" title={LISTEN_COMPLETION_TITLE} detail={LISTEN_COMPLETION_DETAIL} on={enabled} onChange={change} />
    {snapshot.saveError ? <Text accessibilityRole="alert" style={{ color: theme.colors.muted, fontSize: 14, paddingBottom: 8 }}>沒有存到，請再按一次。</Text> : null}
  </>;
}
