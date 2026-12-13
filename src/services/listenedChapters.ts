import type { ReaderPreferencesStorage } from './readerPreferences';

/**
 * 朗讀聽完就算讀完 (光佑 2026-12-13, Q15750): which chapters of a day's plan were really listened to.
 *
 * A chapter counts once the parts that were played cover 90% of its length and its last ten seconds were reached.
 * "Played" comes from the native player's own progress events (position, playing, rate), never from a JS timer:
 * between two events the player was playing and the position moved no further than the time that passed × the
 * speed + 2 seconds. A bigger jump is a drag, and the part jumped over is not counted. Pauses, a phone call, the
 * app being closed and the chapter continued later all add up, because what was played is kept on the phone by
 * (member, plan date, chapter): written every five seconds of playing and at each pause, for the last seven days
 * (the window a day can still be completed in).
 *
 * `playedSpans` is the whole judgment and can be replaced (`judge`). It also holds the fallback for a phone that
 * sends no progress events in the background: back in front, if the time since the last playing event × the speed
 * is enough to have played everything between there and where the player is now (less ten seconds), all of it
 * counts, across the day's whole queue. Whether events do arrive on a locked screen has not been measured on a
 * phone yet (docs/features/narration.md); the events rule and the fallback give the same answer when they do.
 * A drag on the system media card during such a gap is counted as played: accepted, and written down there.
 */
const LISTENED_SHARE = 0.9;
const END_WITHIN_SECONDS = 10;
const SEEK_ALLOWANCE_SECONDS = 2;
const SAVE_EVERY_MS = 5000;
const KEEP_DAYS = 7;

/** One progress event of the native player, for one reference of the day's plan. */
export interface ListenSample {
  /** The plan's own reference (a chapter, or the part of one a day assigns). */
  reference: string;
  /** When the event came, on a clock that keeps running while the app is in the background. */
  atMs: number;
  /** Seconds into the recording. */
  position: number;
  playing: boolean;
  rate: number;
  /** The part of the recording that is this reference: 0..duration for a whole chapter. */
  start: number;
  end: number;
}
export interface PlayedSpan { reference: string; from: number; to: number; }
export interface ListenQueue {
  /** The day's references in reading order. */
  order: readonly string[];
  /** A reference's part of its recording, once the player has said how long it is; null while unknown. */
  windowOf(reference: string): { start: number; end: number } | null;
}
export type ListenJudge = (previous: ListenSample | null, next: ListenSample, queue: ListenQueue) => PlayedSpan[];

export const playedSpans: ListenJudge = (previous, next, queue) => {
  if (!previous || !previous.playing) return [];
  const couldPlay = (next.atMs - previous.atMs) / 1000 * previous.rate;
  if (couldPlay < 0) return [];
  if (previous.reference === next.reference) {
    const moved = next.position - previous.position;
    return moved > 0 && moved <= couldPlay + SEEK_ALLOWANCE_SECONDS ? [{ reference: next.reference, from: previous.position, to: next.position }] : [];
  }
  // Another chapter: only forward through the day's queue, and only when there was time to play all of it.
  const from = queue.order.indexOf(previous.reference), to = queue.order.indexOf(next.reference);
  if (from < 0 || to <= from) return [];
  const spans: PlayedSpan[] = [{ reference: previous.reference, from: previous.position, to: previous.end }];
  for (const reference of queue.order.slice(from + 1, to)) {
    const window = queue.windowOf(reference);
    if (!window) return [];
    spans.push({ reference, from: window.start, to: window.end });
  }
  spans.push({ reference: next.reference, from: next.start, to: next.position });
  const needed = spans.reduce((total, span) => total + Math.max(0, span.to - span.from), 0);
  return couldPlay >= needed - END_WITHIN_SECONDS ? spans.filter((span) => span.to > span.from) : [];
};

export interface ChapterListen { start: number; end: number; played: Array<[number, number]>; }

export function chapterListened(chapter: ChapterListen): boolean {
  const length = chapter.end - chapter.start;
  if (!(length > 0)) return false;
  let covered = 0, reached = -Infinity;
  for (const [from, to] of chapter.played) {
    const low = Math.max(from, chapter.start), high = Math.min(to, chapter.end);
    if (high > low) { covered += high - low; reached = Math.max(reached, high); }
  }
  return covered >= LISTENED_SHARE * length && reached >= chapter.end - END_WITHIN_SECONDS;
}

function addSpan(played: Array<[number, number]>, from: number, to: number): Array<[number, number]> {
  const merged: Array<[number, number]> = [];
  let low = from, high = to;
  for (const [start, end] of [...played].sort((left, right) => left[0] - right[0])) {
    if (end < low || start > high) merged.push([start, end]);
    else { low = Math.min(low, start); high = Math.max(high, end); }
  }
  merged.push([low, high]);
  return merged.sort((left, right) => left[0] - right[0]);
}

interface MemberState {
  days: Record<string, Record<string, ChapterListen>>;
  /** Days this feature completed by itself: never done twice, not even after the member undoes it. */
  auto: string[];
  /** The one-time line 「朗讀聽完就算讀完，可在我的帳戶關掉」 has been shown. */
  explained: boolean;
  /** The day whose award owes that line: the first day completed by listening. Not kept across restarts. */
  explain: string | null;
  queues: Record<string, readonly string[]>;
  last: ListenSample | null;
  lastDate: string | null;
  savedAt: number;
  dirty: boolean;
  writeTail: Promise<void>;
}

const storageKey = (memberId: string) => `qingmu.reader.listened.v1.m-${Array.from(memberId, (character) => character.codePointAt(0)!.toString(16)).join('_') || 'empty'}`;
const round = (value: number) => Math.round(value * 10) / 10;
const shiftDate = (date: string, days: number) => { const value = new Date(`${date}T12:00:00Z`); value.setUTCDate(value.getUTCDate() + days); return value.toISOString().slice(0, 10); };

export interface ListenedChapters {
  load(memberId: string): Promise<void>;
  /** The day's references in order, for the fallback across the queue. */
  setQueue(memberId: string, date: string, references: readonly string[]): void;
  /** `date` is the plan day being read, not the clock: past midnight a chapter still belongs to its own day. */
  record(memberId: string, date: string, sample: ListenSample): void;
  /** Every reference of the day's plan was listened to. An empty plan is never listened to. */
  dayListened(memberId: string, date: string, references: readonly string[]): boolean;
  /** The day is settled for this feature: it completed it, or saw it already completed. Never completed by it again. */
  autoCompleted(memberId: string, date: string): boolean;
  /** `byListening` false: the day was found completed already (by hand, or on another phone), so no explanation is owed. */
  markAutoCompleted(memberId: string, date: string, byListening?: boolean): void;
  /** True once, for a day this feature completed: the award then carries the line that says it can be turned off. */
  takeFirstExplanation(memberId: string, date: string): boolean;
  flush(): Promise<void>;
}

export function createListenedChapters(storage: ReaderPreferencesStorage, options: { today: () => string; judge?: ListenJudge }): ListenedChapters {
  const judge = options.judge ?? playedSpans;
  const members = new Map<string, MemberState>();
  const stateOf = (memberId: string): MemberState => {
    let state = members.get(memberId);
    if (!state) { state = { days: {}, auto: [], explained: false, explain: null, queues: {}, last: null, lastDate: null, savedAt: -Infinity, dirty: false, writeTail: Promise.resolve() }; members.set(memberId, state); }
    return state;
  };
  const prune = (state: MemberState) => {
    const oldest = shiftDate(options.today(), -KEEP_DAYS);
    for (const date of Object.keys(state.days)) if (date < oldest) delete state.days[date];
    state.auto = state.auto.filter((date) => date >= oldest);
  };
  const save = (memberId: string, state: MemberState, atMs: number) => {
    state.savedAt = atMs; state.dirty = false;
    prune(state);
    const days = Object.fromEntries(Object.entries(state.days).map(([date, chapters]) => [date, Object.fromEntries(Object.entries(chapters).map(([reference, chapter]) => [reference, { s: round(chapter.start), e: round(chapter.end), p: chapter.played.map(([from, to]) => [round(from), round(to)]) }]))]));
    const payload = JSON.stringify({ schemaVersion: 1, owner: memberId, days, auto: state.auto, explained: state.explained });
    state.writeTail = state.writeTail.then(() => storage.setItem(storageKey(memberId), payload)).catch(() => undefined);
  };
  return {
    async load(memberId) {
      const state = stateOf(memberId);
      let raw: string | null = null;
      try { raw = await storage.getItem(storageKey(memberId)); } catch { return; }
      if (!raw) return;
      try {
        const saved = JSON.parse(raw) as { schemaVersion?: unknown; owner?: unknown; days?: Record<string, Record<string, { s: number; e: number; p: Array<[number, number]> }>>; auto?: unknown; explained?: unknown };
        if (saved.schemaVersion !== 1 || saved.owner !== memberId) return;
        for (const [date, chapters] of Object.entries(saved.days ?? {})) {
          for (const [reference, chapter] of Object.entries(chapters)) {
            if (typeof chapter?.s !== 'number' || typeof chapter.e !== 'number' || !Array.isArray(chapter.p)) continue;
            const kept = state.days[date]?.[reference];
            // What this run already heard is added to what was saved, never replaced by it.
            let played = chapter.p.filter((span) => Array.isArray(span) && typeof span[0] === 'number' && typeof span[1] === 'number');
            for (const [from, to] of kept?.played ?? []) played = addSpan(played, from, to);
            (state.days[date] ??= {})[reference] = { start: kept?.start ?? chapter.s, end: kept?.end ?? chapter.e, played };
          }
        }
        if (Array.isArray(saved.auto)) state.auto = [...new Set([...state.auto, ...saved.auto.filter((date): date is string => typeof date === 'string')])];
        state.explained = state.explained || saved.explained === true;
        prune(state);
      } catch { /* an unreadable record starts empty; nothing is completed from it */ }
    },
    setQueue(memberId, date, references) { stateOf(memberId).queues[date] = references; },
    record(memberId, date, sample) {
      if (!(sample.end > sample.start) || !Number.isFinite(sample.position)) return;
      const state = stateOf(memberId);
      const chapters = (state.days[date] ??= {});
      const queue: ListenQueue = { order: state.queues[date] ?? [sample.reference], windowOf: (reference) => chapters[reference] ? { start: chapters[reference].start, end: chapters[reference].end } : null };
      // A sample of another plan day never joins this one's.
      const spans = judge(state.lastDate === date ? state.last : null, sample, queue);
      const known = chapters[sample.reference];
      chapters[sample.reference] = { start: sample.start, end: sample.end, played: known?.played ?? [] };
      for (const span of spans) {
        const chapter = chapters[span.reference];
        if (!chapter || !(span.to > span.from)) continue;
        chapter.played = addSpan(chapter.played, span.from, span.to);
        state.dirty = true;
      }
      state.last = sample; state.lastDate = date;
      if (state.dirty && (!sample.playing || sample.atMs - state.savedAt >= SAVE_EVERY_MS)) save(memberId, state, sample.atMs);
    },
    dayListened(memberId, date, references) {
      const chapters = members.get(memberId)?.days[date];
      return references.length > 0 && Boolean(chapters) && references.every((reference) => chapters![reference] !== undefined && chapterListened(chapters![reference]));
    },
    autoCompleted(memberId, date) { return members.get(memberId)?.auto.includes(date) === true; },
    markAutoCompleted(memberId, date, byListening = true) {
      const state = stateOf(memberId);
      if (state.auto.includes(date)) return;
      state.auto.push(date);
      if (byListening && !state.explained) state.explain = date;
      save(memberId, state, state.last?.atMs ?? 0);
    },
    takeFirstExplanation(memberId, date) {
      const state = members.get(memberId);
      if (!state || state.explained || state.explain !== date) return false;
      state.explained = true; state.explain = null;
      save(memberId, state, state.last?.atMs ?? 0);
      return true;
    },
    async flush() { await Promise.all([...members.values()].map((state) => state.writeTail)); },
  };
}
