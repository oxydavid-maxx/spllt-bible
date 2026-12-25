import { useEffect, useState, useSyncExternalStore } from 'react';
import { Text } from 'react-native';
import { SettingSwitch } from '../SettingRows';
import * as Updates from 'expo-updates';
import { runtimeConfig } from '../../config/runtime';
import { useAuthSnapshot } from '../../services/authSession';
import { createGamificationApiClient } from '../../services/gamificationApiClient';
import { isAppHidden, subscribeAppHidden } from '../../services/appVisibility';
import { autoUpdateBlockers } from '../../services/autoUpdateGuard';
import { readViewerCapabilities, useViewerCapabilities } from '../../services/viewerCapabilities';
import { lightChanged } from '../look';
import { RELOAD_SCREEN } from '../restartInNewLight';
import { theme } from '../Theme';

/**
 * 光佑 20261021 (「不能 default 更新嗎？對老人家很不友善」): older members almost never close the app fully, so
 * a downloaded update no longer waits for a cold start. Back after this long away, the app reloads into it,
 * unless something is in use (src/services/autoUpdateGuard.ts). Replaces 2026-10-19's "never reload".
 */
export const AUTO_APPLY_AWAY_MS = 30 * 60_000;
const REPAINT_AWAY_MS = 10 * 60_000;

// A downloaded update (or a roll-back to the store build) is waiting for the next launch or a quiet return.
let downloaded = false;

/** Fire after rendering; a stalled/offline update service never owns the app's loading state. */
export async function checkOtaUpdateInBackground(): Promise<void> {
  try {
    // NEVER is reserved for the isolated native CI build. Read the installed binary's policy,
    // not OTA manifest metadata, so a CI export can never switch off a production installation.
    if (!Updates.isEnabled || Updates.checkAutomatically !== Updates.UpdatesCheckAutomaticallyValue.ON_ERROR_RECOVERY) return;
    const result = await Updates.checkForUpdateAsync();
    if (result.isAvailable || result.isRollBackToEmbedded) {
      const fetched = await Updates.fetchUpdateAsync();
      if (fetched.isNew || fetched.isRollBackToEmbedded) downloaded = true;
    }
    // Downloading never reloads: reading and narration carry on. It is put in place on a quiet return (below).
  } catch {
    // The embedded/cached update remains usable; startup has already continued.
  }
}

let startupCheckStarted = false;
function startStartupCheck(): void {
  if (startupCheckStarted) return;
  startupCheckStarted = true;
  void checkOtaUpdateInBackground();
}

let hiddenSince: number | null = null;
let deciding = false;
/**
 * Back after AUTO_APPLY_AWAY_MS: reload into a downloaded update when nothing is in use; with nothing waiting,
 * ask once more, since an app left open for days would otherwise never hear of a newer update. Only after this
 * launch's own check was allowed (a preview phone waits for its administrator, as at startup). No timer, no
 * polling: it runs on the return itself.
 */
async function applyOnReturn(awayMs: number): Promise<void> {
  // Evening came while the app was away: it starts again in the dark (外觀, look.ts), under the same rules as an update.
  // Not after a glance at another app: the scripture would go back to the top of its chapter.
  const repaint = awayMs >= REPAINT_AWAY_MS && lightChanged();
  if (deciding || (!repaint && (awayMs < AUTO_APPLY_AWAY_MS || !startupCheckStarted))) return;
  deciding = true;
  try {
    if (!downloaded && !repaint) { await checkOtaUpdateInBackground(); return; }
    // Narration playing, an unsaved input or an open panel: leave it for a later quiet return or the next launch.
    if ((await autoUpdateBlockers()).length > 0 || isAppHidden()) return;
    await Updates.reloadAsync({ reloadScreenOptions: RELOAD_SCREEN });
  } catch {
    // A refused reload leaves the update for the next launch.
  } finally {
    deciding = false;
  }
}
function watchReturns(): () => void {
  return subscribeAppHidden((hidden) => {
    if (hidden) { if (hiddenSince === null) hiddenSince = Date.now(); return; }
    const since = hiddenSince;
    hiddenSince = null;
    if (since !== null) void applyOnReturn(Date.now() - since);
  });
}

// Updates.channel is fixed at startup. Retain a successful selection across account-route remounts;
// the native override owns persistence across process restarts.
let channelSelection: { startedOn: string | null; preview: boolean } | null = null;
const selectionListeners = new Set<() => void>();
function subscribeSelection(listener: () => void): () => void { selectionListeners.add(listener); return () => { selectionListeners.delete(listener); }; }
function previewSelected(): boolean { return channelSelection?.startedOn === Updates.channel ? channelSelection.preview : Updates.channel === 'preview'; }
function selectChannel(preview: boolean): boolean {
  try {
    Updates.setUpdateRequestHeadersOverride({ 'expo-channel-name': preview ? 'preview' : 'production' });
  } catch {
    return false;
  }
  channelSelection = { startedOn: Updates.channel, preview };
  selectionListeners.forEach((listener) => listener());
  return true;
}
// The override is saved on the phone and outlives the session that set it, yet only an administrator or a member on
// the testers' list (光佑 2026-12-12) sees the switch. Whoever else holds the phone (signed out, another member, a
// removed role) goes back to production.
function leavePreviewUnlessAdministrator(isAdministrator: boolean): void {
  if (!isAdministrator && previewSelected()) selectChannel(false);
}
type PreviewCapabilities = { canViewAllScores: boolean; canUsePreviewUpdates?: boolean };
/** Administrators, and the testers the private settings name; nobody else gets updates before everyone. */
export function mayUsePreviewUpdates(capabilities: PreviewCapabilities | null | undefined): boolean {
  return capabilities?.canViewAllScores === true || capabilities?.canUsePreviewUpdates === true;
}
export function OtaUpdateCheck() {
  const auth = useAuthSnapshot();
  const session = auth.status === 'signed-in' ? auth.session : null;
  // Same key as useViewerCapabilities, so a lookup the account page starts at the same time is one request.
  // The root layout is not a focused screen, so it uses the shared reader rather than the focus-driven hook.
  const viewerKey = session ? JSON.stringify([session.memberId, session.sessionToken, auth.epoch]) : null;
  useEffect(() => watchReturns(), []);
  useEffect(() => {
    // Production phones (everyone but an administrator testing preview) check at once, with no extra request.
    if (!previewSelected()) { startStartupCheck(); return; }
    // Decide who holds a preview phone before anything is downloaded from preview.
    if (auth.status === 'signed-out') { leavePreviewUnlessAdministrator(false); startStartupCheck(); return; }
    if (!session || !viewerKey) return; // Restoring or expired sign-in: wait for a definite member.
    let active = true;
    const client = createGamificationApiClient({ baseUrl: runtimeConfig({ QINGMU_API_BASE_URL: process.env.EXPO_PUBLIC_QINGMU_API_BASE_URL }).apiBaseUrl, token: session.sessionToken, memberId: session.memberId });
    void readViewerCapabilities(viewerKey, () => client.getCapabilities()).then((value) => {
      if (!active) return;
      leavePreviewUnlessAdministrator(mayUsePreviewUpdates(value));
      startStartupCheck();
    }).catch(() => undefined); // Role unconfirmed (offline/server error): keep the selection, skip this launch's preview check.
    return () => { active = false; };
  }, [auth.status, viewerKey]);
  return null;
}

/**
 * A definite "not an administrator" (role removed, another member) ends preview on this phone. The account page's
 * 管理者 section calls it before deciding to draw nothing, so a removed role still leaves preview there (2026-10-31).
 */
export function useEndPreviewForNonAdministrator(capabilities: PreviewCapabilities | null | undefined): void {
  useEffect(() => { if (capabilities) leavePreviewUnlessAdministrator(mayUsePreviewUpdates(capabilities)); }, [capabilities]);
}

/** One of the account page's administrator rows: the same shared lookup as its neighbours (#73). */
export function AdminOtaUpdatesEntry() {
  const capabilities = useViewerCapabilities();
  const preview = useSyncExternalStore(subscribeSelection, previewSelected, previewSelected);
  const [message, setMessage] = useState<string | null>(null);
  useEndPreviewForNonAdministrator(capabilities);
  if (!mayUsePreviewUpdates(capabilities)) return null;

  const changeChannel = (enabled: boolean) => {
    setMessage(selectChannel(enabled) ? null : '暫時無法切換，請稍後再試。');
  };
  return <>
    <SettingSwitch testID="ota-preview-switch" icon="flask-outline" title="先收到測試版更新" detail={preview ? '關掉再重開兩次，就回到舊版' : '打開再重開兩次，就換成測試版'} hint="先拿到還沒發給大家的修正，驗收用。" on={preview} onChange={changeChannel} />
    {message ? <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.muted, fontSize: 14, lineHeight: 20, paddingBottom: 10 }}>{message}</Text> : null}
  </>;
}
