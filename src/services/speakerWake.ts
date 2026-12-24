/**
 * The first word of a chapter (光佑 2026-12-24: 「開頭的啟示錄第 xx 章，啟這個字聲音沒有聽到」). The 和合本 recordings speak
 * 0.15 s into the file, and a phone's speaker or headset that was silent takes a few tenths of a second to come on, so
 * the word was played to nobody. When a member starts a chapter from its beginning, the first moment runs without
 * sound, which wakes the speaker, and the chapter is then read from the beginning.
 *
 * Driven by the player's own status events: timers stop while the app is in the background. The volume always comes
 * back, whatever ends the wait: a pause, an error, another chapter (`stop`), or two and a half seconds.
 */
export interface WakePlayer {
  volume: number;
  readonly currentTime: number;
  play(): void;
  seekTo(seconds: number, before?: number, after?: number): Promise<void>;
  addListener(event: 'playbackStatusUpdate', listener: (status: { playing?: boolean; currentTime?: number; error?: unknown; didJustFinish?: boolean }) => void): { remove(): void };
}
const AWAKE_AFTER_S = 0.3;
const GIVE_UP_MS = 2500;

/** Plays; returns what puts the sound back at once when the chapter is let go before the speaker is awake. */
export function playFromTheFirstWord(player: WakePlayer, start: number, play: () => Promise<void>): { started: Promise<void>; stop: () => void } {
  if (Math.abs(player.currentTime - start) >= AWAKE_AFTER_S) return { started: play(), stop: () => undefined };
  let done = false, rewinding = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  player.volume = 0;
  const finish = () => {
    if (done) return;
    done = true;
    subscription.remove();
    if (timer) clearTimeout(timer);
    player.volume = 1;
  };
  let heard = false;
  const subscription = player.addListener('playbackStatusUpdate', (status) => {
    if (done || rewinding) return;
    if (status.error || status.didJustFinish || (heard && status.playing === false)) { finish(); return; }
    if (status.playing !== true) return;
    heard = true;
    if ((status.currentTime ?? 0) - start < AWAKE_AFTER_S) return;
    rewinding = true;
    player.seekTo(start, 0, 0).then(finish, finish);
  });
  timer = setTimeout(finish, GIVE_UP_MS);
  const started = play().catch((error) => { finish(); throw error; });
  return { started, stop: finish };
}
