import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { playFromTheFirstWord, type WakePlayer } from '../../src/services/speakerWake';

/** 光佑 2026-12-24: the first word of 啟示錄 was not heard; the recording speaks before the speaker is awake. */
type Status = Parameters<Parameters<WakePlayer['addListener']>[1]>[0];
function setup(currentTime = 0) {
  const listeners = new Set<(status: Status) => void>();
  const order: string[] = [];
  let volume = 1;
  const player = {
    currentTime,
    get volume() { return volume; }, set volume(value: number) { volume = value; order.push(`volume ${value}`); },
    play: vi.fn(() => { order.push('play'); }),
    seekTo: vi.fn(async (seconds: number) => { order.push(`seek ${seconds}`); }),
    addListener: (_event: string, listener: (status: Status) => void) => { listeners.add(listener); return { remove: () => { listeners.delete(listener); } }; },
  };
  const say = async (status: Status) => { listeners.forEach((listener) => listener(status)); await vi.advanceTimersByTimeAsync(0); };
  const start = (from = 0) => playFromTheFirstWord(player as unknown as WakePlayer, from, async () => player.play());
  return { player, order, say, start, listeners };
}
beforeEach(() => vi.useFakeTimers()); afterEach(() => vi.useRealTimers());

describe('the first word of a chapter', () => {
  it('runs a moment without sound, goes back, and then reads aloud', async () => {
    const { order, say, start, listeners } = setup();
    await start().started;
    await say({ playing: true, currentTime: 0 }); await say({ playing: true, currentTime: 0.5 });
    expect(order).toEqual(['volume 0', 'play', 'seek 0', 'volume 1']);
    expect(listeners.size).toBe(0);
  });
  it('goes back to the first verse of a day that starts inside a chapter', async () => {
    const { order, say, start } = setup(61.2);
    await start(61.2).started; await say({ playing: true, currentTime: 61.6 });
    expect(order).toContain('seek 61.2');
  });
  it('leaves a chapter that is already under way alone', async () => {
    const { order, start } = setup(42);
    await start().started;
    expect(order).toEqual(['play']);
  });
  it.each([
    ['a pause', async (t: ReturnType<typeof setup>) => { await t.say({ playing: true, currentTime: 0.1 }); await t.say({ playing: false, currentTime: 0.1 }); }],
    ['an error', async (t: ReturnType<typeof setup>) => t.say({ error: 'x' })],
    ['silence from the player', async () => { await vi.advanceTimersByTimeAsync(2500); }],
  ])('puts the sound back after %s', async (_name, end) => {
    const t = setup(); await t.start().started; await end(t);
    expect(t.player.volume).toBe(1); expect(t.listeners.size).toBe(0);
  });
  it('puts the sound back when another chapter takes over, and when play is refused', async () => {
    const t = setup(); const wake = t.start(); await wake.started; wake.stop();
    expect(t.player.volume).toBe(1);
    const refused = playFromTheFirstWord(t.player as unknown as WakePlayer, 0, async () => { throw new Error('no'); });
    await expect(refused.started).rejects.toThrow('no');
    expect(t.player.volume).toBe(1);
  });
});
