import React, { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** 答題 on the reader (光佑 2026-12-24): finishing the reading opens the church's form by itself, once. */
const shared = vi.hoisted(() => ({ active: new Set<() => void>(), client: { getLink: vi.fn(), checkLink: vi.fn(), getAnswerReminder: async () => true } as { getLink: ReturnType<typeof vi.fn>; checkLink: ReturnType<typeof vi.fn> }, hidden: false, pages: new Map<string, string>(), os: 'android', open: vi.fn(), alert: vi.fn(), access: { quiz: true } }));
vi.mock('../../src/ui/ChoiceSheet', () => ({ askChoice: shared.alert }));
vi.mock('react-native', () => ({ Platform: { get OS() { return shared.os; } } }));
vi.mock('../../src/services/authSession', () => ({ getAuthSnapshot: () => ({ session: { memberId: 'self' } }) }));
vi.mock('../../src/services/scorePages', () => ({ scorePageOf: async (_member: string, date: string) => shared.pages.get(date) ?? null, keepScorePage: async (_member: string, date: string, url: string) => { shared.pages.set(date, url); }, forgetScorePage: async (_member: string, date: string) => { shared.pages.delete(date); } }));
vi.mock('expo-web-browser', () => ({ openBrowserAsync: shared.open }));
vi.mock('../../src/services/appVisibility', () => ({ isAppHidden: () => shared.hidden, subscribeAppActive: (listener: () => void) => { shared.active.add(listener); return () => shared.active.delete(listener); } }));
vi.mock('../../src/ui/quiz/accessStore', () => ({ useAccessSnapshot: () => ({ access: shared.access }), useQuizClient: () => shared.client }));
import { forgetFreshScore, FRESH_SCORE_MS, keepFreshScore } from '../../src/ui/quiz/freshScore';
import { useDayQuiz, type DayQuiz } from '../../src/ui/quiz/useDayQuiz';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const DAY = '2027-01-06', URL = 'https://docs.google.com/forms/d/e/x/viewform';
const link = (status: 'none' | 'open' | 'answered', score: number | null = null, date = DAY) => ({ date, status, url: status === 'none' ? null : URL, score, maxScore: null, needsGroup: false, readUrl: status === 'none' ? null : `${URL}?entry.7=done`, signIn: true, who: '光佑・應許小組' });
let finished = false;
let quiz: DayQuiz, tree: ReactTestRenderer | null = null;
const Probe = ({ date, focused }: { date: string; focused: boolean }) => { quiz = useDayQuiz(date, focused, () => finished); return null; };
const show = async (date = DAY, focused = true) => { await act(async () => { const node = createElement(Probe, { date, focused }); if (tree) tree.update(node); else tree = create(node); }); };
const comeBack = async () => { await act(async () => { shared.active.forEach((listener) => listener()); }); };

beforeEach(() => { vi.clearAllMocks(); finished = false; shared.pages.clear(); forgetFreshScore('self', DAY); shared.os = 'android'; shared.access.quiz = true; shared.open.mockResolvedValue({ type: 'opened' }); shared.client.getLink.mockImplementation(async (date: string) => link('open', null, date)); });
afterEach(() => { act(() => tree?.unmount()); tree = null; shared.active.clear(); });

describe('the form inside the app (光佑 2026-12-24)', () => {
  const inside = (status: 'open' | 'answered' = 'open') => ({ ...link(status), signIn: false });
  it('opens over the reader with what was filled in, and looks for the score only when it was sent', async () => {
    shared.client.getLink.mockResolvedValue(inside());
    await show(); await act(async () => quiz.open());
    expect(quiz.form).toMatchObject({ date: DAY, url: URL, who: '光佑・應許小組' });
    expect(shared.open).not.toHaveBeenCalled();
    await act(async () => quiz.closeForm(false));
    expect([quiz.form, shared.client.checkLink.mock.calls.length]).toEqual([null, 0]);
    shared.client.checkLink.mockResolvedValue({ ...inside('answered'), score: 9 });
    await act(async () => quiz.open()); await act(async () => quiz.closeForm(true));
    expect(quiz.view).toMatchObject({ status: 'answered', score: 9 });
  });
  it('shows the score at once from Google\u2019s own page, keeps it while the server has not read it, then takes the server\u2019s', async () => {
    vi.useFakeTimers();
    try {
      shared.client.getLink.mockResolvedValue(inside()); shared.client.checkLink.mockResolvedValue(inside());
      await show(); await act(async () => quiz.open());
      await act(async () => quiz.keepPoints(DAY, { score: 3, maxScore: 10 })); await act(async () => quiz.closeForm(true));
      expect([quiz.view?.status, quiz.view?.score, quiz.looking]).toEqual(['answered', 3, false]);
      // Looking at the answers before the server has them: the score stays, and no empty form opens.
      await act(async () => quiz.open()); await act(async () => quiz.closeForm(false)); await act(async () => { await vi.advanceTimersByTimeAsync(19_000); });
      await comeBack(); await act(async () => quiz.openDate(DAY));
      expect([quiz.view?.score, quiz.form, shared.alert.mock.calls.at(-1)![0].title]).toEqual([3, null, '1/6 3 分']);
      shared.client.checkLink.mockResolvedValue({ ...inside('answered'), score: 4 });
      const before = quiz.checked; await act(async () => { await vi.advanceTimersByTimeAsync(20_000); });
      expect([quiz.view?.score, quiz.checked]).toEqual([4, before + 1]);
    } finally { vi.useRealTimers(); }
  });
  it('gives way to the server after a few minutes, when the answer was sent under another name', async () => {
    vi.useFakeTimers();
    try {
      shared.client.getLink.mockResolvedValue(inside());
      await show(); await act(async () => keepFreshScore('self', DAY, { score: 3, maxScore: 10 }));
      expect(quiz.view?.score).toBe(3);
      shared.client.getLink.mockResolvedValue({ ...inside('answered'), score: null }); await comeBack();
      expect(quiz.view?.score).toBe(3);
      shared.client.getLink.mockResolvedValue(inside()); await comeBack();
      expect(quiz.view?.score).toBe(3);
      await act(async () => { await vi.advanceTimersByTimeAsync(FRESH_SCORE_MS + 1); });
      expect([quiz.view?.status, quiz.view?.score]).toEqual(['open', null]);
    } finally { vi.useRealTimers(); }
  });
  it('asks the server when those minutes are over, so an answer read late never opens an empty form', async () => {
    vi.useFakeTimers();
    try {
      shared.client.getLink.mockResolvedValue(inside());
      await show(); await act(async () => keepFreshScore('self', DAY, { score: 3, maxScore: 10 }));
      shared.client.getLink.mockResolvedValue({ ...inside('answered'), score: 3 });
      await act(async () => { await vi.advanceTimersByTimeAsync(FRESH_SCORE_MS + 1); });
      expect([quiz.view?.status, quiz.view?.score]).toEqual(['answered', 3]);
    } finally { vi.useRealTimers(); }
  });
  it('finished by listening with the screen off: waits, and opens once the member is looking', async () => {
    shared.client.getLink.mockResolvedValue(inside()); shared.hidden = true;
    await show(); await act(async () => quiz.openAfterReading());
    expect(quiz.form).toBeNull();
    shared.hidden = false; await comeBack();
    expect(quiz.form?.date).toBe(DAY);
  });
  it('never opens an empty form for a day already answered: its own score page, or the score alone', async () => {
    shared.client.getLink.mockResolvedValue({ ...inside('answered'), score: 8 });
    await show(); await act(async () => quiz.open());
    expect([quiz.form, shared.open.mock.calls.length, shared.alert.mock.calls.at(-1)]).toEqual([null, 0, [expect.objectContaining({ title: '1/6 8 分', primary: '好' })]]);
    await act(async () => quiz.keepScore(DAY, `${URL}/viewscore?viewscore=x`)); await act(async () => quiz.open());
    expect(quiz.form).toMatchObject({ url: `${URL}/viewscore?viewscore=x`, answered: true });
  });
  it('測試者: today answered shows 再答一次 where the score is, clears the day and opens the form; a member never sees it', async () => {
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-24T13:00:00Z'));
    try {
      const today = '2026-12-24', answered = { ...link('answered', 3, today), signIn: false };
      shared.client.getLink.mockResolvedValue(answered); shared.pages.set(today, `${URL}/viewscore?viewscore=x`);
      await show(today); await act(async () => quiz.open());
      expect([quiz.form?.answered, shared.alert.mock.calls.length]).toEqual([true, 0]);
      await act(async () => quiz.closeForm(false));
      Object.assign(shared.access, { tester: true });
      const retakeToday = vi.fn(async () => ({ ...link('open', null, today), signIn: false })); Object.assign(shared.client, { retakeToday });
      await show(today); await act(async () => quiz.open());
      const choice = shared.alert.mock.calls.at(-1)![0];
      expect(choice).toMatchObject({ title: '今天 3 分', primary: '再答一次', secondary: '看對錯' });
      await act(async () => { choice.onPrimary(); });
      expect([retakeToday.mock.calls.length, shared.pages.has(today), quiz.form?.answered, quiz.view?.status]).toEqual([1, false, false, 'open']);
    } finally { vi.useRealTimers(); Object.assign(shared.access, { tester: false }); }
  });
  it('iPhone: the browser comes only after the sheet has gone down', async () => {
    shared.os = 'ios'; vi.useFakeTimers();
    try {
      shared.client.getLink.mockResolvedValue(inside());
      await show(); await act(async () => quiz.open()); act(() => quiz.openInBrowser());
      expect([quiz.form, shared.open.mock.calls.length]).toEqual([null, 0]);
      await act(async () => { await vi.advanceTimersByTimeAsync(1_000); });
      expect(shared.open.mock.calls).toEqual([[URL]]);
    } finally { vi.useRealTimers(); }
  });
  it('ticks 已經完成 only for a day finished in the app', async () => {
    shared.client.getLink.mockResolvedValue(inside());
    finished = true; await show(); await act(async () => quiz.open());
    expect(quiz.form?.url).toBe(`${URL}?entry.7=done`);
  });
  it('moves to the phone’s browser when the form’s page asks for it', async () => {
    shared.client.getLink.mockResolvedValue(inside());
    await show(); await act(async () => quiz.open()); await act(async () => quiz.openInBrowser());
    expect([quiz.form, shared.open.mock.calls]).toEqual([null, [[URL]]]);
  });
});
describe('a form Google wants a sign-in for: the phone’s browser', () => {
  it('opens by itself once, and turns green only when the form has the answer', async () => {
    await show();
    await act(async () => { quiz.openAfterReading(); quiz.openAfterReading(); });
    expect(shared.open.mock.calls).toEqual([[URL]]);
    shared.client.checkLink.mockResolvedValue(link('open'));
    await comeBack();
    expect(quiz.view?.status).toBe('open');
    await act(async () => quiz.open());
    shared.client.checkLink.mockResolvedValue(link('answered', 9));
    await comeBack();
    expect(quiz.view).toMatchObject({ status: 'answered', score: 9 });
  });
  it.each(['none', 'answered'] as const)('stays closed when the day is %s', async (status) => {
    shared.client.getLink.mockResolvedValue(link(status));
    await show(); await act(async () => quiz.openAfterReading());
    expect(shared.open).not.toHaveBeenCalled();
  });
  it('checks at once when the iPhone sheet is closed, where the app never left the front', async () => {
    shared.open.mockResolvedValue({ type: 'cancel' }); shared.client.checkLink.mockResolvedValue(link('answered', 7));
    await show(); await act(async () => quiz.open());
    expect(shared.client.checkLink).toHaveBeenCalledTimes(1);
    expect(quiz.view?.score).toBe(7);
  });
  it('opens another day from the calendar, checks it on coming back, and keeps the day on screen', async () => {
    await show(DAY, false); await act(async () => quiz.openDate('2027-01-02'));
    shared.client.checkLink.mockResolvedValue(link('answered', 5, '2027-01-02'));
    await comeBack();
    expect(shared.client.checkLink.mock.calls).toEqual([['2027-01-02']]);
    expect(quiz.view).toBeNull();
  });
  it('asks again for about a minute, and stops as soon as the answer is there', async () => {
    vi.useFakeTimers();
    try {
      shared.client.checkLink.mockResolvedValue(link('open'));
      await show(); await act(async () => quiz.open()); await comeBack();
      await act(async () => { await vi.advanceTimersByTimeAsync(20_000); });
      expect(shared.client.checkLink).toHaveBeenCalledTimes(2);
      shared.client.checkLink.mockResolvedValue(link('answered', 6));
      await act(async () => { await vi.advanceTimersByTimeAsync(300_000); });
      expect([shared.client.checkLink.mock.calls.length, quiz.view?.score]).toEqual([3, 6]);
    } finally { vi.useRealTimers(); }
  });
  it('asks nothing for a member without 答題', async () => {
    shared.access.quiz = false; await show(); await act(async () => { quiz.open(); quiz.openAfterReading(); });
    expect([quiz.view, shared.client.getLink.mock.calls.length, shared.open.mock.calls.length]).toEqual([null, 0, 0]);
  });
  it('opens nothing for the member who signed out, or for whoever signed in next', async () => {
    const first = shared.client; let answer!: (value: unknown) => void;
    await show();
    first.getLink.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    await act(async () => quiz.openDate('2027-01-02'));
    shared.client = { getLink: vi.fn(async (date: string) => link('open', null, date)), checkLink: vi.fn() };
    try {
      await show();
      await act(async () => answer(link('open', null, '2027-01-02')));
      expect(shared.open).not.toHaveBeenCalled();
      // and the next member's own form still opens
      await act(async () => quiz.openAfterReading());
      expect(shared.open).toHaveBeenCalledTimes(1);
    } finally { act(() => tree?.unmount()); tree = null; shared.client = first; }
  });
  it('opens when the day was read faster than the network answered, but not on another day', async () => {
    const answers: Array<(value: unknown) => void> = [];
    shared.client.getLink.mockImplementation(() => new Promise((resolve) => { answers.push(resolve); }));
    await show(); await act(async () => quiz.openAfterReading());
    expect(shared.open).not.toHaveBeenCalled();
    await act(async () => answers.forEach((answer) => answer(link('open'))));
    expect(shared.open).toHaveBeenCalledTimes(1);
    answers.length = 0;
    await show('2027-01-07'); await act(async () => quiz.openAfterReading());
    await show('2027-01-08');
    await act(async () => answers.forEach((answer) => answer(link('open', null, '2027-01-07'))));
    expect(shared.open).toHaveBeenCalledTimes(1);
  });
  it('says so when there is no network, and when today has no questions yet', async () => {
    await show();
    shared.client.getLink.mockRejectedValue(new Error('offline')); await act(async () => quiz.openDate('2027-01-02'));
    shared.client.getLink.mockResolvedValue(link('none')); await act(async () => quiz.openDate(DAY));
    expect(shared.alert.mock.calls.map((call) => call[0].title)).toEqual(['沒有連上網路', expect.stringContaining('還沒開放')]);
  });
  it('asks for the small group once, before the first form, then opens it', async () => {
    await show();
    shared.client.getLink.mockResolvedValue({ ...link('open'), needsGroup: true });
    await act(async () => quiz.openDate(DAY));
    expect([shared.open.mock.calls.length, quiz.ask?.date]).toEqual([0, DAY]);
    shared.client.getLink.mockResolvedValue(link('open'));
    await act(async () => quiz.answerAsk(true));
    expect([shared.open.mock.calls.length, quiz.ask]).toEqual([1, null]);
  });
  it('says it is looking after the form, and stops saying so after a minute without an answer', async () => {
    vi.useFakeTimers();
    try {
      shared.client.checkLink.mockResolvedValue(link('open'));
      await show(); expect(quiz.looking).toBe(false);
      await act(async () => quiz.open()); await comeBack();
      expect(quiz.looking).toBe(true);
      await act(async () => { await vi.advanceTimersByTimeAsync(80_000); });
      expect(quiz.looking).toBe(false);
    } finally { vi.useRealTimers(); }
  });
});
