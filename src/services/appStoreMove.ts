/**
 * 換裝橫幅 (光佑 2026-12-06): the app went live on the App Store on 2026-12-06, and every iPhone was a TestFlight
 * install. A TestFlight install must be replaced once from the App Store to keep getting updates, so a TestFlight
 * iPhone shows a quiet banner on the reader and the notice board (never a full-screen prompt: 光佑 「不要這麼暴力」).
 * 「3 天後再提醒」 hides it on both pages for three days. Once the phone runs the App Store build its receipt says so
 * (src/services/iosInstallSource.ts) and the banner is gone for good.
 *
 * No react-native here, so the rule loads in the Node tests; the screen part is src/ui/AppStoreMoveBanner.tsx.
 */
import type { IosInstallSource } from './iosInstallSource';

export const APP_STORE_URL = 'https://apps.apple.com/tw/app/id6822755754';
export const APP_STORE_MOVE_SNOOZE_KEY = 'qingmu.appStoreMove.snoozedUntil';
export const APP_STORE_MOVE_SNOOZE_MS = 3 * 24 * 60 * 60 * 1000;
export const APP_STORE_MOVE_TEXT = '你現在用的是測試版。竹科聖經已正式上架，換裝一次之後就會自動更新，積分都留著。';

/** Shown only on a TestFlight install, and not while a snooze is running. */
export function shouldShowAppStoreMove(source: IosInstallSource | null, snoozedUntil: number | null, now: number): boolean {
  if (source !== 'testflight') return false;
  return snoozedUntil === null || !Number.isFinite(snoozedUntil) || now >= snoozedUntil;
}

export function parseSnoozedUntil(stored: string | null): number | null {
  if (!stored) return null;
  const value = Number(stored);
  return Number.isFinite(value) && value > 0 ? value : null;
}
