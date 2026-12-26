import { useEffect, useRef, useState, type ReactNode } from 'react';
import * as Application from 'expo-application';
import * as Updates from 'expo-updates';
import { Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { clearAuthSession, clearAuthSessionIfCurrent, retryAuthProfile, useAuthSnapshot } from '../services/authSession';
import { createApiClient } from '../services/apiClient';
import { runtimeConfig } from '../config/runtime';
import { GoogleLoginCard } from './GoogleLoginCard';
import { appVersionLabel, buildAccountSurfaceModel } from './accountSurface';
import { theme } from './Theme';
import { roomFor } from './textSize';
import { taipeiDate } from '../domain/gamificationV1';
import { ThanksRing } from './thanks/ThanksRing';
import { tierOf, useThanks } from './thanks/thanks2026';
import { ReminderSettings } from './ReminderSettings';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { getReminderRuntimeOwner, useReminderRuntimeSnapshot } from '../services/reminderRuntime';

/**
 * 我的帳戶 as approved (光佑 2026-12-24, 第十七版 f2): me, 提醒, 其他, 管理者, 登出. The route hands in what has its own storage
 * and requests, and where 個人資料 is, so this surface stays free of navigation.
 */
export function AccountSurface({ thanks, adminEntry, answerReminder, others, onOpenProfile, subtitle }: { /** 「豐盛小組・主堂」 under the name. */ subtitle?: string | null; /** 謝謝你 2026, under the name. */ thanks?: ReactNode; adminEntry?: ReactNode; answerReminder?: ReactNode; others?: ReactNode; onOpenProfile?: () => void } = {}) {
  const auth = useAuthSnapshot();
  const session = auth.session;
  const profile = session && auth.profile?.memberId === session.memberId ? auth.profile : null;
  const tier = tierOf(useThanks(session?.memberId).points, taipeiDate());
  const runtime = getReminderRuntimeOwner();
  const reminders = useReminderRuntimeSnapshot();
  const [profileRetrying, setProfileRetrying] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(false);
  const deletePending = useRef(false);
  useEffect(() => { setConfirmDelete(false); setDeleteError(false); }, [session?.memberId, session?.sessionToken]);
  const deleteAccount = async () => {
    if (!session || deletePending.current) return;
    deletePending.current = true; setDeleting(true); setDeleteError(false);
    try {
      const client = createApiClient({ baseUrl: runtimeConfig({ QINGMU_API_BASE_URL: process.env.EXPO_PUBLIC_QINGMU_API_BASE_URL }).apiBaseUrl, token: session.sessionToken, memberId: session.memberId });
      await client.deleteAccount();
      clearAuthSessionIfCurrent(session);
    } catch { setDeleteError(true); }
    finally { deletePending.current = false; setDeleting(false); }
  };
  const model = buildAccountSurfaceModel({ status: auth.status, profile, profileStatus: auth.profileStatus });
  const saveReminderSettings = async (next: Partial<{ readingEnabled: boolean; meetingEnabled: boolean; readingTime: string; meetingAdvanceMinutes: number }>) => {
    await runtime?.savePreferences(next);
  };
  const signOut = () => { clearAuthSession(); };
  const versionLabel = appVersionLabel(Application.nativeApplicationVersion, null,
    { isEmbeddedLaunch: Updates.isEmbeddedLaunch, updateId: Updates.updateId, createdAt: Updates.createdAt });

  if (confirmDelete && session) return <View style={styles.card}>
    <Text accessibilityRole="header" style={styles.title}>刪除帳號與資料</Text>
    <Text style={styles.body}>這會永久刪除你的帳號與伺服器上的個人資料，無法復原。</Text>
    <Text style={styles.body}>讀經進度、積分和好友資料也會刪除。</Text>
    <Text style={styles.body}>刪除完成後會登出，回到登入頁。</Text>
    {deleteError ? <Text accessibilityRole="alert" style={styles.error}>目前無法刪除帳號，請檢查網路後重試。</Text> : null}
    <Pressable accessibilityRole="button" accessibilityLabel="取消" disabled={deleting} onPress={() => { setConfirmDelete(false); setDeleteError(false); }} style={styles.secondary}><Text style={styles.secondaryText}>取消</Text></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="確認刪除" accessibilityState={{ busy: deleting, disabled: deleting }} disabled={deleting} onPress={deleteAccount} style={styles.destructive}><Text style={styles.destructiveText}>{deleting ? '正在刪除帳號…' : '確認刪除'}</Text></Pressable>
  </View>;
  return (
    <View style={styles.card}>
      {model.mode === 'signed-in' && profile ? <>
        <Pressable accessibilityRole="button" accessibilityLabel={`${profile.displayName}，改名字、小組、在哪裡聚會`} onPress={onOpenProfile} style={styles.me}>
          <ThanksRing tier={tier} size={model.avatarUrl ? 50 : roomFor(50)}>{model.avatarUrl ? <Image accessibilityLabel={`帳戶頭像：${profile.displayName}`} source={{ uri: model.avatarUrl }} style={styles.avatarImage} /> : <Text style={styles.avatar}>{model.avatarLabel}</Text>}</ThanksRing>
          <View style={styles.meText}><Text numberOfLines={1} style={styles.name}>{profile.displayName}</Text>{subtitle ? <Text numberOfLines={1} style={styles.where}>{subtitle}</Text> : null}</View>
          {onOpenProfile ? <MaterialCommunityIcons name="chevron-right" size={22} color={theme.colors.borderStrong} /> : null}
        </Pressable>
        {thanks}
        <ReminderSettings
          {...reminders}
          onRetry={async () => { if (reminders.error === 'save') await runtime?.retrySave(); else await runtime?.retryLoad(); }}
          onReadingChange={(enabled) => { void saveReminderSettings({ readingEnabled: enabled }); }}
          onMeetingChange={(enabled) => { void saveReminderSettings({ meetingEnabled: enabled }); }}
          onReadingTimeChange={(value) => { void saveReminderSettings({ readingTime: value }); }}
          onMeetingAdvanceChange={(value) => { void saveReminderSettings({ meetingAdvanceMinutes: value }); }}
          onOpenSettings={() => { void Linking.openSettings(); }}
          showMeeting={false}
        >{answerReminder}</ReminderSettings>
        {others}
        {adminEntry}
        <Pressable accessibilityRole="button" accessibilityLabel="登出" onPress={signOut} style={styles.secondary}><Text style={styles.secondaryText}>登出</Text></Pressable>
      </> : model.mode === 'loading' || model.mode === 'error' || model.mode === 'empty' ? <>
        <Text style={styles.title}>{model.mode === 'error' ? '暫時無法載入帳戶資料' : model.mode === 'empty' ? '尚未取得帳戶資料' : '正在載入帳戶資料'}</Text>
        <Text style={styles.body}>{model.mode === 'loading' ? '正在載入你的資料。' : '身份已確認，可以重新載入個人資料。'}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="重試載入帳戶資料" disabled={profileRetrying} onPress={() => { setProfileRetrying(true); void retryAuthProfile().catch(() => undefined).finally(() => setProfileRetrying(false)); }} style={styles.secondary}><Text style={styles.secondaryText}>{profileRetrying ? '載入中…' : '重試載入'}</Text></Pressable>
      </> : <>
        <Text style={styles.title}>{model.mode === 'reauthenticate' ? '登入狀態已過期' : '竹科靈糧堂聖經帳戶'}</Text>
        <GoogleLoginCard baseUrl={runtimeConfig({ QINGMU_API_BASE_URL: process.env.EXPO_PUBLIC_QINGMU_API_BASE_URL }).apiBaseUrl} />
      </>}
      {/* The version shows in every state, including a profile that failed to load: that tester still needs to say which build they have. */}
      <View style={styles.foot}>
        {auth.status === 'signed-in' && session ? <Pressable accessibilityRole="button" accessibilityLabel="刪除帳號與資料" hitSlop={8} onPress={() => { setConfirmDelete(true); }} style={styles.quiet}><Text style={styles.quietText}>刪除帳號與資料</Text></Pressable> : <View />}
        {versionLabel ? <Text style={styles.version}>{versionLabel}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  me: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14, backgroundColor: theme.colors.surface }, meText: { flex: 1 },
  name: { color: theme.colors.ink, fontSize: 19, lineHeight: 26, fontWeight: '800' }, where: { color: theme.colors.muted, fontSize: 14, lineHeight: 20 },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 4 },
  // The identity block reads left-aligned like a member row on a printed roster.
  // The 72dp centred avatar was the only element on the screen with no job.
  card: { flexGrow: 1, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 24, gap: 7, backgroundColor: theme.colors.background },
  avatar: { width: roomFor(50), height: roomFor(50), borderRadius: roomFor(25), backgroundColor: theme.colors.primaryFill, color: theme.colors.white, fontSize: 22, lineHeight: 50, fontWeight: '700', textAlign: 'center', textAlignVertical: 'center' },
  avatarImage: { width: 50, height: 50, borderRadius: 25, borderColor: theme.colors.borderStrong, borderWidth: theme.control.hairline },
  title: { color: theme.colors.ink, fontSize: theme.type.display.size, lineHeight: theme.type.display.line, fontWeight: '800' },
  body: { color: theme.colors.muted, fontSize: theme.type.body.size, lineHeight: theme.type.body.line },
  secondary: { minHeight: theme.control.tap, backgroundColor: theme.colors.surface, borderColor: theme.colors.primary, borderWidth: theme.control.hairline, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { color: theme.colors.primaryText, fontSize: 16, fontWeight: '700' },
  destructive: { minHeight: theme.control.tap, borderRadius: theme.radius.button, backgroundColor: theme.colors.dangerFill, alignItems: 'center', justifyContent: 'center' },
  destructiveText: { color: theme.colors.white, fontSize: theme.type.label.size, fontWeight: '700' },
  error: { color: theme.colors.danger, fontSize: theme.type.body.size, lineHeight: theme.type.body.line },
  quiet: { minHeight: 32, alignSelf: 'flex-start', justifyContent: 'center' },
  version: { flexShrink: 1, textAlign: 'right', color: theme.colors.muted, fontSize: theme.type.caption.size, lineHeight: theme.type.caption.line },
  quietText: { color: theme.colors.danger, fontSize: theme.type.caption.size, lineHeight: theme.type.caption.line, textDecorationLine: 'underline' },
});
