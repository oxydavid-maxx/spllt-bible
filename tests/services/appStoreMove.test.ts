import { describe, expect, it } from 'vitest';
import { APP_STORE_MOVE_SNOOZE_MS, APP_STORE_MOVE_TEXT, APP_STORE_URL, parseSnoozedUntil, shouldShowAppStoreMove } from '../../src/services/appStoreMove';

const NOW = Date.UTC(2026, 11, 7, 2, 0, 0);

describe('the App Store 換裝 banner (光佑 2026-12-06)', () => {
  it('shows only on a TestFlight install', () => {
    expect(shouldShowAppStoreMove('testflight', null, NOW)).toBe(true);
    for (const source of ['app-store', 'store-unknown', 'other', null] as const) {
      expect(shouldShowAppStoreMove(source, null, NOW)).toBe(false);
    }
  });

  it('3 天後再提醒 hides it for three days, then it comes back', () => {
    const until = NOW + APP_STORE_MOVE_SNOOZE_MS;
    expect(APP_STORE_MOVE_SNOOZE_MS).toBe(3 * 24 * 60 * 60 * 1000);
    expect(shouldShowAppStoreMove('testflight', until, NOW)).toBe(false);
    expect(shouldShowAppStoreMove('testflight', until, until - 1)).toBe(false);
    expect(shouldShowAppStoreMove('testflight', until, until)).toBe(true);
  });

  it('an App Store install never sees it, snoozed or not', () => {
    expect(shouldShowAppStoreMove('app-store', NOW - 1, NOW)).toBe(false);
  });

  it('reads a stored snooze and ignores a broken one', () => {
    expect(parseSnoozedUntil(String(NOW))).toBe(NOW);
    for (const stored of [null, '', 'abc', '-5', '0']) expect(parseSnoozedUntil(stored)).toBeNull();
  });

  it('says it is the test build in at most two lines and links the App Store listing', () => {
    expect(APP_STORE_MOVE_TEXT.startsWith('你現在用的是測試版')).toBe(true);
    expect(APP_STORE_MOVE_TEXT).not.toMatch(/日記/);
    expect(APP_STORE_URL).toBe('https://apps.apple.com/tw/app/id6822755754');
  });
});
