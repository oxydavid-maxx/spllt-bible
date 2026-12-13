import { describe, expect, it } from 'vitest';
import { chapterListened, createListenedChapters, playedSpans, type ListenSample } from '../../src/services/listenedChapters';

// 朗讀聽完就算讀完 (光佑 2026-12-13, Q15750): a chapter counts once the parts really played cover 90% of it and the
// last ten seconds were reached. Played = what the native player's own progress events show, never a JS timer.
const sample = (reference: string, atSeconds: number, position: number, more: Partial<ListenSample> = {}): ListenSample => ({ reference, atMs: atSeconds * 1000, position, playing: true, rate: 1, start: 0, end: 300, ...more });
const queue = (lengths: Record<string, number>) => ({ order: Object.keys(lengths), windowOf: (reference: string) => lengths[reference] === undefined ? null : { start: 0, end: lengths[reference] } });

function memoryStorage() {
  const items = new Map<string, string>();
  let writes = 0;
  return { items, writes: () => writes, getItem: async (key: string) => items.get(key) ?? null, setItem: async (key: string, value: string) => { writes += 1; items.set(key, value); } };
}

/** Plays `reference` from `from` to `to` seconds with an event every half second, as the player sends them. */
function play(store: ReturnType<typeof createListenedChapters>, date: string, reference: string, clock: { at: number }, from: number, to: number, length: number, rate = 1) {
  for (let position = from; position <= to; position += 0.5 * rate) {
    store.record('m', date, sample(reference, clock.at, position, { end: length, rate }));
    clock.at += 0.5;
  }
  clock.at -= 0.5;
}

describe('判定：兩次進度事件之間有沒有真的播過', () => {
  const q = queue({ A: 300, B: 200, C: 250 });

  it('一直在播、位置前進不超過經過時間 × 速度 + 2 秒：整段算播過', () => {
    expect(playedSpans(sample('A', 0, 10), sample('A', 0.5, 10.5), q)).toEqual([{ reference: 'A', from: 10, to: 10.5 }]);
    // 1.5 倍速：半秒走 0.75 秒。
    expect(playedSpans(sample('A', 0, 10, { rate: 1.5 }), sample('A', 0.5, 10.75, { rate: 1.5 }), q)).toEqual([{ reference: 'A', from: 10, to: 10.75 }]);
    // 鎖屏時事件隔很久才來一次，位置跟時間對得上，一樣算。
    expect(playedSpans(sample('A', 0, 10), sample('A', 120, 130), q)).toEqual([{ reference: 'A', from: 10, to: 130 }]);
  });

  it('位置跳得比時間多就是拖曳：跳過的那段不算；往回拖也不算', () => {
    expect(playedSpans(sample('A', 0, 10), sample('A', 0.5, 200), q)).toEqual([]);
    expect(playedSpans(sample('A', 0, 100), sample('A', 0.5, 20), q)).toEqual([]);
  });

  it('上一個事件是暫停：中間沒有播', () => {
    expect(playedSpans(sample('A', 0, 10, { playing: false }), sample('A', 60, 11), q)).toEqual([]);
    expect(playedSpans(null, sample('A', 0, 10), q)).toEqual([]);
  });

  it('一章播完接下一章 (連讀)：上一章的尾巴和下一章的開頭都算', () => {
    expect(playedSpans(sample('A', 0, 299.6), sample('B', 1, 0.4, { end: 200 }), q)).toEqual([{ reference: 'A', from: 299.6, to: 300 }, { reference: 'B', from: 0, to: 0.4 }]);
  });

  it('播到一半自己跳去下一章：時間不夠播完剩下的，什麼都不算', () => {
    expect(playedSpans(sample('A', 0, 30), sample('B', 1, 0.2, { end: 200 }), q)).toEqual([]);
  });

  it('退路 (背景收不到事件)：經過時間 × 速度夠播完中間各章，就都算播過', () => {
    // A 的 100 秒起沒再收到事件；回前景時在 C 的 40 秒。要播 200 (A 剩下) + 200 (B) + 40 (C) = 440 秒。
    const spans = [{ reference: 'A', from: 100, to: 300 }, { reference: 'B', from: 0, to: 200 }, { reference: 'C', from: 0, to: 40 }];
    expect(playedSpans(sample('A', 0, 100), sample('C', 440, 40, { end: 250 }), q)).toEqual(spans);
    // 少 10 秒以內也算；再少就不算。
    expect(playedSpans(sample('A', 0, 100), sample('C', 431, 40, { end: 250 }), q)).toEqual(spans);
    expect(playedSpans(sample('A', 0, 100), sample('C', 400, 40, { end: 250 }), q)).toEqual([]);
    // 1.5 倍速：經過時間 × 速度。
    expect(playedSpans(sample('A', 0, 100, { rate: 1.5 }), sample('C', 294, 40, { end: 250 }), q)).toEqual(spans);
  });

  it('退路只往後接：往回的章、不在今天計畫裡的章、中間有不知道長度的章，都不算', () => {
    expect(playedSpans(sample('C', 0, 100, { end: 250 }), sample('A', 900, 40), q)).toEqual([]);
    expect(playedSpans(sample('A', 0, 100), sample('X', 900, 40), q)).toEqual([]);
    const unknownMiddle = { order: ['A', 'B', 'C'], windowOf: (reference: string) => reference === 'B' ? null : { start: 0, end: 300 } };
    expect(playedSpans(sample('A', 0, 100), sample('C', 900, 40), unknownMiddle)).toEqual([]);
  });
});

describe('一章算不算聽完', () => {
  it('涵蓋 90% 而且播到最後 10 秒內', () => {
    expect(chapterListened({ start: 0, end: 300, played: [[0, 300]] })).toBe(true);
    expect(chapterListened({ start: 0, end: 300, played: [[0, 150], [170, 295]] })).toBe(true); // 275/300, reached 295
    expect(chapterListened({ start: 0, end: 300, played: [[0, 280]] })).toBe(false);            // 93% but never reached the end
    expect(chapterListened({ start: 0, end: 300, played: [[100, 300]] })).toBe(false);           // the end, but 67%
    expect(chapterListened({ start: 0, end: 300, played: [[290, 300]] })).toBe(false);           // dragged to the end
  });

  it('只排到一段經文的章：照那一段的長度算', () => {
    expect(chapterListened({ start: 60, end: 160, played: [[60, 158]] })).toBe(true);
    expect(chapterListened({ start: 60, end: 160, played: [[0, 60]] })).toBe(false);
  });
});

describe('記錄：照 (成員、計畫日期、章) 存在本機', () => {
  const today = () => '2026-12-08';

  it('從頭聽完今天每一章才算；有一章沒聽就不算', async () => {
    const storage = memoryStorage();
    const store = createListenedChapters(storage, { today });
    await store.load('m');
    const clock = { at: 0 };
    store.setQueue('m', '2026-12-08', ['A', 'B']);
    play(store, '2026-12-08', 'A', clock, 0, 300, 300);
    expect(store.dayListened('m', '2026-12-08', ['A', 'B'])).toBe(false);
    play(store, '2026-12-08', 'B', clock, 0, 200, 200);
    expect(store.dayListened('m', '2026-12-08', ['A', 'B'])).toBe(true);
    expect(store.dayListened('m', '2026-12-08', [])).toBe(false);
    // Another day's plan with the same chapter is its own record.
    expect(store.dayListened('m', '2026-12-09', ['A', 'B'])).toBe(false);
  });

  it('拖到最後不算；1.5 倍速聽完算；聽一半暫停再續播也算', async () => {
    const store = createListenedChapters(memoryStorage(), { today });
    await store.load('m');
    const clock = { at: 0 };
    play(store, '2026-12-08', 'A', clock, 0, 20, 300);
    clock.at += 0.5;
    play(store, '2026-12-08', 'A', clock, 290, 300, 300); // dragged
    expect(store.dayListened('m', '2026-12-08', ['A'])).toBe(false);
    play(store, '2026-12-08', 'B', clock, 0, 200, 200, 1.5);
    expect(store.dayListened('m', '2026-12-08', ['B'])).toBe(true);
    play(store, '2026-12-08', 'C', clock, 0, 120, 250);
    store.record('m', '2026-12-08', sample('C', clock.at, 120, { end: 250, playing: false }));
    clock.at += 3600; // an hour's pause, a phone call
    play(store, '2026-12-08', 'C', clock, 120, 250, 250);
    expect(store.dayListened('m', '2026-12-08', ['C'])).toBe(true);
  });

  it('App 被關掉後續播照算：每 5 秒和暫停時落地，重開讀得回來', async () => {
    const storage = memoryStorage();
    const first = createListenedChapters(storage, { today });
    await first.load('m');
    const clock = { at: 0 };
    play(first, '2026-12-08', 'A', clock, 0, 150, 300);
    await first.flush();
    // About one write every five seconds of playing, not one per event.
    expect(storage.writes()).toBeGreaterThanOrEqual(25);
    expect(storage.writes()).toBeLessThanOrEqual(35);
    const before = storage.writes();
    first.record('m', '2026-12-08', sample('A', clock.at + 0.5, 150.5, { playing: false }));
    await first.flush();
    expect(storage.writes()).toBe(before + 1);
    // The app is killed here; a new process continues the chapter.
    const second = createListenedChapters(storage, { today });
    await second.load('m');
    clock.at += 600;
    play(second, '2026-12-08', 'A', clock, 150, 300, 300);
    expect(second.dayListened('m', '2026-12-08', ['A'])).toBe(true);
  });

  it('只留補登窗口的 7 天；每個成員各存各的', async () => {
    const storage = memoryStorage();
    let day = '2026-12-01';
    const store = createListenedChapters(storage, { today: () => day });
    await store.load('m'); await store.load('n');
    const clock = { at: 0 };
    play(store, '2026-12-01', 'A', clock, 0, 300, 300);
    expect(store.dayListened('m', '2026-12-01', ['A'])).toBe(true);
    expect(store.dayListened('n', '2026-12-01', ['A'])).toBe(false);
    day = '2026-12-09';
    play(store, '2026-12-09', 'A', clock, 0, 300, 300);
    await store.flush();
    const again = createListenedChapters(storage, { today: () => day });
    await again.load('m');
    expect(again.dayListened('m', '2026-12-09', ['A'])).toBe(true);
    expect(again.dayListened('m', '2026-12-01', ['A'])).toBe(false);
  });

  it('自動完成過的那天不再觸發 (撤銷後也不會)；第一次的說明只出現一次', async () => {
    const storage = memoryStorage();
    const store = createListenedChapters(storage, { today });
    await store.load('m');
    expect(store.autoCompleted('m', '2026-12-08')).toBe(false);
    store.markAutoCompleted('m', '2026-12-08');
    expect(store.autoCompleted('m', '2026-12-08')).toBe(true);
    expect(store.autoCompleted('m', '2026-12-07')).toBe(false);
    expect(store.takeFirstExplanation('m', '2026-12-08')).toBe(true);
    expect(store.takeFirstExplanation('m', '2026-12-08')).toBe(false);
    await store.flush();
    const again = createListenedChapters(storage, { today });
    await again.load('m');
    expect(again.autoCompleted('m', '2026-12-08')).toBe(true);
    again.markAutoCompleted('m', '2026-12-07');
    expect(again.takeFirstExplanation('m', '2026-12-07')).toBe(false);
    // A day found completed by hand is settled too, and owes no explanation.
    const other = createListenedChapters(memoryStorage(), { today });
    await other.load('m');
    other.markAutoCompleted('m', '2026-12-06', false);
    expect(other.autoCompleted('m', '2026-12-06')).toBe(true);
    expect(other.takeFirstExplanation('m', '2026-12-06')).toBe(false);
    other.markAutoCompleted('m', '2026-12-08');
    expect(other.takeFirstExplanation('m', '2026-12-06')).toBe(false);
    expect(other.takeFirstExplanation('m', '2026-12-08')).toBe(true);
  });

  it('判定是一個可以換掉的函式', async () => {
    const store = createListenedChapters(memoryStorage(), { today, judge: (_previous, next) => [{ reference: next.reference, from: next.start, to: next.end }] });
    await store.load('m');
    store.record('m', '2026-12-08', sample('A', 0, 1));
    expect(store.dayListened('m', '2026-12-08', ['A'])).toBe(true);
  });
});
