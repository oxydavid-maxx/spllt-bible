import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import type { NarrationStatus } from './ChapterAudioControls';
import { LISTEN_COMPLETION_AVAILABLE, listenCompletionPreferences, listenedChapters } from './listenCompletionStores';

/**
 * 朗讀聽完就算讀完 on the reader (光佑 2026-12-13): every reference of the plan day being read was listened to from
 * the start → the day is completed through the same `complete()` the 完成讀經 button calls (sync, the completion
 * window and undo included). A day read with the eyes is still completed by hand.
 *
 * - The day is the plan day on screen (`date`), not the clock: past midnight a chapter belongs to its own day.
 * - Once per day: a day this completed, or found completed already, is never completed by it again, also after
 *   the member undoes it.
 * - On a locked screen it completes all the same; the award waits for the app to be in front again (the
 *   completion controller already keeps it until then).
 */
export function useListenCompletion(input: {
  memberId: string | null;
  date: string;
  references: readonly string[];
  /** The day can be completed now: it has a reading, is inside the completion window, and is not completed. */
  canComplete: boolean;
  /** The day is completed already (by hand, or on another phone). */
  completed: boolean;
  complete: () => void;
}): { onNarrationStatus: (reference: string, status: NarrationStatus) => void; takeFirstExplanation: (date: string) => boolean } {
  const { memberId } = input;
  const read = useCallback(() => listenCompletionPreferences.getSnapshot(memberId), [memberId]);
  const preference = useSyncExternalStore(listenCompletionPreferences.subscribe, read, read);
  useEffect(() => {
    if (!LISTEN_COMPLETION_AVAILABLE || !memberId) return;
    void listenCompletionPreferences.load(memberId);
    void listenedChapters.load(memberId);
  }, [memberId]);
  const on = LISTEN_COMPLETION_AVAILABLE && memberId !== null && preference.ready && preference.preferences.enabled;
  const latest = useRef({ ...input, on });
  latest.current = { ...input, on };
  const onNarrationStatus = useCallback((reference: string, status: NarrationStatus) => {
    const now = latest.current;
    if (!now.on || !now.memberId) return;
    listenedChapters.setQueue(now.memberId, now.date, now.references);
    listenedChapters.record(now.memberId, now.date, { reference, ...status });
    // A day that is already completed is settled: undone later, it is not completed again by listening.
    if (now.completed) { listenedChapters.markAutoCompleted(now.memberId, now.date, false); return; }
    if (!now.canComplete || listenedChapters.autoCompleted(now.memberId, now.date) || !listenedChapters.dayListened(now.memberId, now.date, now.references)) return;
    listenedChapters.markAutoCompleted(now.memberId, now.date);
    now.complete();
  }, []);
  const takeFirstExplanation = useCallback((date: string) => Boolean(latest.current.memberId) && listenedChapters.takeFirstExplanation(latest.current.memberId!, date), []);
  return { onNarrationStatus, takeFirstExplanation };
}
