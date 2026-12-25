import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { taipeiDate } from '../../domain/gamificationV1';
import { shortDateLabel, type QuizLinkView, type QuizYear } from '../../domain/quiz';
import { isAppHidden, subscribeAppActive } from '../../services/appVisibility';
import type { QuizClient } from '../../services/quizClient';
import { getAuthSnapshot } from '../../services/authSession';
import { forgetScorePage, keepScorePage, scorePageOf } from '../../services/scorePages';
import { keepDraft, withDraft } from './formDraft';
import { forgetFreshScore, keepFreshScore, subscribeFreshScore, withFreshScore } from './freshScore';
import { askChoice } from '../ChoiceSheet';
import { useAccessSnapshot, useQuizClient } from './accessStore';

/**
 * 答題 (光佑 2026-12-24): the church's own form, opened inside the app (QuizFormSheet) with the name and small group
 * filled in, and 「已經完成」 ticked for a day finished in the app. A form Google wants a sign-in for opens in the phone's
 * browser. The app never answers it. Finishing the reading opens it by itself, once, unless it is answered already or
 * the day has none. The owner's script reads the day's form every minute, so coming back asks at once and a few more
 * times; until the answer is there nothing says it is, so an answer that was not sent never looks sent.
 * An answer sent inside the app has its score at once: Google's own score page is on screen with the total on it (光佑
 * 2026-12-25「那個查分數太久了」). The server still counts it a minute later, for the small group and the points page.
 *
 * Everything belongs to one signed-in member (`client`): an answer that arrives after signing out, or for whoever signed
 * in next, is dropped and opens nothing.
 */
export const CHECK_AGAIN_MS = [20_000, 25_000, 30_000];
const memberOf = () => getAuthSnapshot().session?.memberId ?? '';
/** iPhone: the browser cannot come up from a sheet that is on its way down. */
export const SHEET_AWAY_MS = 700;
interface Kept { client: QuizClient; link: QuizLinkView }

export interface DayQuiz {
  view: QuizLinkView | null;
  open(): void;
  /** The form on screen now; `who` is what was filled in; `answered` when it is the score page of a day already answered. */
  form: { client: QuizClient; date: string; url: string; browserUrl: string; who: string; answered: boolean } | null;
  /** The page with the points and the right answers, kept on this phone to look at again. */
  keepScore(date: string, url: string): void;
  /** The total on that page, shown on the pencil at once. */
  keepPoints(date: string, points: { score: number; maxScore: number }): void;
  /** What is chosen on a form left half way: filled in again the next time it is opened. */
  keepDraft(date: string, draft: string | null): void;
  closeForm(sent: boolean): void;
  /** Google wants a sign-in, or its page did not come: the same form in the phone's browser. */
  openInBrowser(): void;
  /** 按完成: the form opens by itself, once a day. */
  openAfterReading(): void;
  openDate(date: string): void;
  /** Just back from the form and looking for the answer: a minute at most. */
  looking: boolean;
  /** The form waits for a small group: once, the first time (27 of the 28 members had none, 2026-12-24). */
  ask: { client: QuizClient; date: string } | null;
  answerAsk(chosen: boolean): void;
  /** Goes up when a form just answered was looked for, so a page of points knows to read again. */
  checked: number;
}

const dayName = (date: string) => date === taipeiDate() ? '今天' : shortDateLabel(date).split(' ')[0];
/** `finished`: that day's chapters are done in the app, so the form's 「今天讀經進度已經完成了嗎？」 is ticked (光佑 2026-12-24「同意」). */
export function useDayQuiz(date: string, focused: boolean, finished: (date: string) => boolean = () => false): DayQuiz {
  const { access } = useAccessSnapshot();
  const signedIn = useQuizClient();
  const client = access.quiz ? signedIn : null;
  const [kept, setKept] = useState<Kept | null>(null);
  const [checked, setChecked] = useState(0);
  const [looking, setLooking] = useState<{ client: QuizClient; date: string } | null>(null);
  const [ask, setAsk] = useState<{ client: QuizClient; date: string } | null>(null);
  const [form, setForm] = useState<DayQuiz['form']>(null);
  const done = useRef(finished); done.current = finished;
  const live = useRef({ client, date, focused });
  live.current = { client, date, focused };
  const mine = useCallback((asked: QuizClient) => live.current.client === asked, []);
  const keep = useCallback((asked: QuizClient, link: QuizLinkView) => { if (mine(asked) && live.current.date === link.date) setKept({ client: asked, link }); }, [mine]);
  // `kept` holds what the server said; a score just read off Google's page, here or on another page of the app, is laid over it for `view`.
  const [, drawAgain] = useState(0);
  useEffect(() => subscribeFreshScore((overOn) => {
    const draw = () => drawAgain((count) => count + 1), asked = live.current.client;
    // Its time is up while the page is still open: the server has had minutes to read the answer, so ask before showing 答題 again.
    if (asked && overOn === live.current.date) void asked.getLink(overOn).then((link) => keep(asked, link)).catch(() => undefined).finally(draw); else draw();
  }), [keep]);

  // The form that is open over the app, and the next time to look for its answer.
  const away = useRef<{ client: QuizClient; date: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const offered = useRef(new Set<string>());
  const waiting = useRef<(() => void) | null>(null);
  const stop = useCallback(() => { if (timer.current) clearTimeout(timer.current); timer.current = null; }, []);
  useEffect(() => () => { stop(); away.current = null; waiting.current = null; offered.current.clear(); }, [client, stop]);
  useEffect(() => () => { live.current = { ...live.current, client: null }; }, []);

  const check = useCallback((asked: QuizClient, day: string, turn = 0) => {
    stop();
    if (!mine(asked)) return;
    if (turn === 0) setLooking({ client: asked, date: day });
    const again = () => {
      if (!mine(asked)) return;
      const wait = CHECK_AGAIN_MS[turn];
      if (wait === undefined) setLooking(null); else timer.current = setTimeout(() => check(asked, day, turn + 1), wait);
    };
    asked.checkLink(day).then((link) => {
      if (!mine(asked)) return;
      keep(asked, link);
      if (link.status === 'answered' && link.score !== null) { setLooking(null); setChecked((count) => count + 1); } else again();
    }).catch(again);
  }, [keep, mine, stop]);

  useEffect(() => { if (client && focused) client.getLink(date).then((link) => keep(client, link)).catch(() => undefined); }, [client, date, focused, keep]);
  // Whichever page opened the form, coming back to the app asks for that day.
  useEffect(() => {
    if (!client) return;
    return subscribeAppActive(() => {
      const back = away.current, held = waiting.current;
      away.current = null; waiting.current = null;
      if (held) held();
      else if (back) check(back.client, back.date);
      else if (live.current.focused) client.getLink(live.current.date).then((link) => keep(client, link)).catch(() => undefined);
    });
  }, [client, check, keep]);

  const browse = useCallback((asked: QuizClient, day: string, url: string) => {
    const opened = { client: asked, date: day };
    away.current = opened;
    // iPhone's sheet keeps the app in front, so closing it is the only sign; Android answers at once and the app comes back to the front.
    void WebBrowser.openBrowserAsync(url).then((result) => {
      if ((result.type !== 'cancel' && result.type !== 'dismiss') || away.current !== opened) return;
      away.current = null;
      check(asked, day);
    }).catch(() => { away.current = null; });
  }, [check]);
  const tester = useRef(false); tester.current = access.tester;
  const again = useRef<(asked: QuizClient, day: string) => void>(() => undefined);
  const show = useCallback((asked: QuizClient, from: QuizLinkView) => {
    if (!mine(asked)) return;
    const link = withFreshScore(memberOf(), from);
    if (!link.url) {
      const today = link.date === taipeiDate();
      void asked.getAnswerReminder().catch(() => false).then((on) => { if (mine(asked)) askChoice({ title: `${dayName(link.date)}的題目還沒開放`, body: today && on ? '開放時會通知你。' : '晚一點再來看看。', primary: '好' }); });
      return;
    }
    // Answered once a day: tapping the score shows the same page again, never an empty form.
    if (link.status === 'answered') {
      void scorePageOf(memberOf(), link.date).then((url) => {
        if (!mine(asked)) return;
        const look = () => { if (url && mine(asked)) setForm({ client: asked, date: link.date, url, browserUrl: url, who: '', answered: true }); };
        const title = link.score === null ? `${dayName(link.date)}答過了` : `${dayName(link.date)} ${link.score} 分`;
        const body = link.score === null ? '分數等一下就會出來。' : '這支手機沒有這份的對錯。在 LINE 答的，請看 LINE 的表單。';
        // 測試者 (光佑 2026-12-24「如何重新測試，你有給方法了嗎？」), gone from 2027: answering today again starts where the score is.
        if (tester.current && link.date === taipeiDate() && link.date < '2027-01-01') askChoice({ title, body: '測試用：再答一次，今天的分數會清掉重算。', primary: '再答一次', onPrimary: () => again.current(asked, link.date), secondary: url ? '看對錯' : '關閉', onSecondary: look });
        else if (url) look();
        else askChoice({ title, body, primary: '好' });
      });
      return;
    }
    if (link.needsGroup) { setAsk({ client: asked, date: link.date }); return; }
    const url = withDraft(memberOf(), link.date, (done.current(link.date) && link.readUrl) || link.url);
    if (!link.signIn) { setForm({ client: asked, date: link.date, url, browserUrl: url, who: link.who, answered: false }); return; }
    browse(asked, link.date, url);
  }, [browse, mine]);
  const retry = useRef<(day: string) => void>(() => undefined);
  const openDate = useCallback((day: string) => {
    const asked = live.current.client;
    if (asked) asked.getLink(day).then((link) => { keep(asked, link); show(asked, link); }).catch(() => { if (mine(asked)) askChoice({ title: '沒有連上網路', body: '連上以後再按一次。', primary: '再試一次', onPrimary: () => retry.current(day), secondary: '關閉' }); });
  }, [keep, mine, show]);
  retry.current = openDate;
  // The kept score page goes before and after: the server may have opened the day although its answer never arrived.
  again.current = (asked, day) => { void forgetScorePage(memberOf(), day).then(() => asked.retakeToday()).then(async (link) => { forgetFreshScore(memberOf(), link.date); await forgetScorePage(memberOf(), link.date); keep(asked, link); setChecked((count) => count + 1); show(asked, link); })
    .catch(() => { if (mine(asked)) askChoice({ title: '沒有清掉', body: '請選好小組、連上網路再按一次。', primary: '好' }); }); };

  const said = kept && kept.client === client && kept.link.date === date ? kept.link : null;
  const view = said && withFreshScore(memberOf(), said);
  return {
    view, checked, openDate,
    looking: looking !== null && looking.client === client && looking.date === date && view?.status !== 'answered',
    ask: ask && ask.client === client ? ask : null,
    form: form && form.client === client ? form : null,
    // Sent: look for the score now. Closed without sending: nothing to look for.
    closeForm: (sent) => { setForm(null); if (sent && form) keepDraft(memberOf(), form.date, null); if (sent && form) check(form.client, form.date); },
    openInBrowser: () => {
      if (!form) return;
      const go = () => browse(form.client, form.date, form.browserUrl);
      setForm(null);
      if (Platform.OS === 'ios') setTimeout(() => { if (mine(form.client)) go(); }, SHEET_AWAY_MS); else go();
    },
    keepDraft: (day, draft) => keepDraft(memberOf(), day, draft),
    keepScore: (day, url) => { void keepScorePage(memberOf(), day, url); },
    keepPoints: (day, points) => { if (client) keepFreshScore(memberOf(), day, points); },
    answerAsk: (chosen) => { setAsk(null); if (chosen && ask) openDate(ask.date); },
    open: () => { if (client && said?.url) show(client, said); else openDate(date); },
    openAfterReading: () => {
      if (!client || offered.current.has(date)) return;
      const offer = (link: QuizLinkView) => {
        if (withFreshScore(memberOf(), link).status !== 'open' || !mine(client) || live.current.date !== link.date || !live.current.focused || offered.current.has(link.date)) return;
        // Finished by listening with the screen off: the form waits until the member is looking.
        if (isAppHidden()) { waiting.current = () => offer(link); return; }
        offered.current.add(link.date);
        show(client, link);
      };
      // Read faster than the network: ask, and open when the answer comes if the same day is still on screen.
      if (said) offer(said); else client.getLink(date).then((link) => { keep(client, link); offer(link); }).catch(() => undefined);
    },
  };
}

/** This year's marks for the plan sheet, read when it opens. */
export function useQuizDays(open: boolean, year: string): QuizYear {
  const { access } = useAccessSnapshot();
  const client = useQuizClient();
  const [kept, setKept] = useState<{ client: QuizClient; days: QuizYear } | null>(null);
  useEffect(() => {
    if (!open || !access.quiz || !client) return;
    let current = true;
    client.getDays(year).then((days) => { if (current) setKept({ client, days }); }).catch(() => undefined);
    return () => { current = false; };
  }, [open, access.quiz, client, year]);
  return kept && kept.client === client && access.quiz ? kept.days : NO_DAYS;
}
const NO_DAYS: QuizYear = { days: {}, since: '' };
