import { useCallback, useEffect, useRef, useState } from 'react';
import * as WebBrowser from 'expo-web-browser';
import type { QuizLinkView, QuizPointsMonth } from '../../domain/quiz';
import { subscribeAppActive } from '../../services/appVisibility';
import { useAccessSnapshot, useQuizClient } from './accessStore';

/**
 * 答題 on the reader (光佑 2026-12-24): the church's own form, opened in the phone's browser over the app with the name
 * and small group filled in. The app never answers it. Reading finished opens it by itself, once, unless it is answered
 * already or the day has no form. On coming back the server has the form read at once; until it holds the answer the chip
 * stays as it was, so it never says 答好了 for an answer that was not sent.
 */
export const CHECK_AGAIN_MS = [20_000, 25_000, 30_000];
export interface DayQuiz { view: QuizLinkView | null; open(): void; openAfterReading(): void; openDate(date: string): void }

export function useDayQuiz(date: string, focused: boolean): DayQuiz {
  const { access } = useAccessSnapshot();
  const client = useQuizClient();
  const on = access.quiz && client !== null;
  const [view, setView] = useState<QuizLinkView | null>(null);
  const live = useRef({ date, client, on }); live.current = { date, client, on };
  const keep = useCallback((next: QuizLinkView) => { if (live.current.date === next.date && live.current.on) setView(next); }, []);
  // The day whose form is open over the app; read again when the app is in front.
  const away = useRef<string | null>(null);
  useEffect(() => { setView((current) => current?.date === date ? current : null); }, [date]);
  const visible = useRef(focused); visible.current = focused;
  useEffect(() => { if (on && client && focused) client.getLink(date).then(keep).catch(() => undefined); }, [on, client, date, focused, keep]);
  // The owner's script reads today's form once a minute: ask now, and a few more times until the answer is there.
  const waiting = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (waiting.current) clearTimeout(waiting.current); }, []);
  const check = useCallback((day: string, turn = 0) => {
    if (waiting.current) clearTimeout(waiting.current);
    const again = () => { const delay = CHECK_AGAIN_MS[turn]; if (delay !== undefined) waiting.current = setTimeout(() => check(day, turn + 1), delay); };
    live.current.client?.checkLink(day).then((link) => { keep(link); if (link.status !== 'answered') again(); }).catch(again);
  }, [keep]);
  // Whichever page opened the form, coming back to the app asks for that day.
  useEffect(() => {
    if (!on || !client) return;
    return subscribeAppActive(() => {
      const back = away.current;
      away.current = null;
      const read = () => { client.getLink(live.current.date).then(keep).catch(() => undefined); };
      if (back) check(back); else if (visible.current) read();
    });
  }, [on, client, check]);
  const show = useCallback((link: QuizLinkView) => {
    if (!link.url) return;
    away.current = link.date;
    // iPhone's sheet keeps the app in front, so closing it is the only sign; Android answers at once and the app comes back to the front.
    void WebBrowser.openBrowserAsync(link.url).then((result) => {
      if (result.type !== 'cancel' && result.type !== 'dismiss' || away.current !== link.date) return;
      away.current = null;
      check(link.date);
    }).catch(() => { away.current = null; });
  }, [check]);
  const openDate = useCallback((day: string) => {
    const { client: now, on: allowed } = live.current;
    if (allowed && now) now.getLink(day).then((link) => { keep(link); show(link); }).catch(() => undefined);
  }, [keep, show]);
  const offered = useRef(new Set<string>());
  return {
    view: on && view?.date === date ? view : null,
    open: () => { if (view?.date === date && view.url) show(view); else openDate(date); },
    openAfterReading: () => {
      if (view?.date !== date || view.status !== 'open' || offered.current.has(date)) return;
      offered.current.add(date);
      show(view);
    },
    openDate,
  };
}

/** The months' 答題 for the plan sheet, read when it opens. */
export function useQuizDays(open: boolean, months: readonly string[]): Record<string, QuizPointsMonth['days'][string]> {
  const { access } = useAccessSnapshot();
  const client = useQuizClient();
  const [days, setDays] = useState<Record<string, QuizPointsMonth['days'][string]>>({});
  const key = months.join('|');
  useEffect(() => {
    if (!open || !access.quiz || !client) { setDays({}); return; }
    let current = true;
    void Promise.all(key.split('|').filter(Boolean).map((month) => client.getPoints(month).then((view) => view.days, () => ({})))).then((all) => { if (current) setDays(Object.assign({}, ...all)); });
    return () => { current = false; };
  }, [open, access.quiz, client, key]);
  return days;
}
