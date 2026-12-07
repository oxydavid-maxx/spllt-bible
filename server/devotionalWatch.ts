import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { devotionalMissingText, type AdminAlert } from './adminAlert';

/**
 * The morning check (2026-12-07): Monday to Saturday the pastor posts the 靈修 before about 07:30, so at 08:00 Taipei
 * a day still without its file means the post never reached the app (LINE did not deliver it, the bot left the
 * group, or the post was refused and its own alert went unseen). The admins are told once that day; Sunday has no
 * 靈修. A server started after 08:00 checks at its first tick.
 */
export const DEVOTIONAL_DUE_HOUR = 8;

function taipeiClock(now: Date): { date: string; hour: number; weekday: number } {
  const shifted = new Date(now.getTime() + 8 * 3600_000);
  return { date: shifted.toISOString().slice(0, 10), hour: shifted.getUTCHours(), weekday: shifted.getUTCDay() };
}

export function devotionalMissingToday(devotionalDir: string, now: Date): string | null {
  const { date, hour, weekday } = taipeiClock(now);
  if (weekday === 0 || hour < DEVOTIONAL_DUE_HOUR) return null;
  return existsSync(join(devotionalDir, `${date.replace(/-/g, '')}.txt`)) ? null : date;
}

export function createDevotionalWatch(options: { devotionalDir: string; alert: AdminAlert; now?: () => Date; intervalMs?: number }) {
  const now = options.now ?? (() => new Date());
  // Remembered on disk, so a restart after 08:00 does not tell the admins a second time.
  const toldFile = (date: string) => join(options.devotionalDir, '.watch', `missing-${date}`);
  let told: string | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  const tick = async (): Promise<string | null> => {
    const missing = devotionalMissingToday(options.devotionalDir, now());
    if (!missing || missing === told || existsSync(toldFile(missing))) return null;
    told = missing;
    try { mkdirSync(join(options.devotionalDir, '.watch'), { recursive: true }); writeFileSync(toldFile(missing), new Date().toISOString()); } catch { /* Telling once more beats not telling. */ }
    await options.alert({ ...devotionalMissingText(missing), key: `devotional-missing:${missing}` }).catch(() => undefined);
    return missing;
  };
  return {
    tick,
    start() {
      if (timer) return;
      timer = setInterval(() => { void tick(); }, options.intervalMs ?? 60_000);
      (timer as { unref?: () => void }).unref?.();
      void tick();
    },
    stop() { if (timer) clearInterval(timer); timer = null; },
  };
}
