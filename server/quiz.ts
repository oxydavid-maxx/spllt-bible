import type { DatabaseSync } from 'node:sqlite';
import { timingSafeEqual } from 'node:crypto';
import { SMALL_GROUPS, type JoinState, type MemberAccess, type QuizDayView, type QuizMonthSummary, type QuizResultView, type QuizWeekView } from '../src/domain/quiz';
import { countsFor, type Congregation } from './congregation';
import { loadForm, readScore, sendFormResponse, QuizFormError, type FormFetch, type QuizForm, type QuizScore } from './quizForm';

/**
 * 答題, the optional invitation code and the testers' list (光佑 2026-12-12).
 *
 * - quiz_forms: the day's form, pasted by an administrator (the teachers make a new form every day). No Sundays.
 * - quiz_submissions: one answer per member per day. The answers go to the church's form (server/quizForm.ts);
 *   the score is whatever the form says. 答題積分 is the sum of those scores and is never added to 讀經積分.
 * - quiz_send_attempts: a send that is on its way to the form, or that got no answer back. Written before the POST,
 *   so a lost reply (or a restart mid-send) is known and never silently sent a second time.
 * - quiz_members: the name and small group written on the form, and where the member stands with the
 *   invitation code. No row means an account from before: every tab, as always.
 *
 * Everything new is off unless the member is on the testers' list or the maintainer has launched it.
 * Account deletion clears the member's rows through the member_id convention (server/accountDeletion.ts).
 */
export interface QuizSettings {
  /** Member IDs who get the new features before everyone else. Private settings, never the repository. */
  testerMemberIds: readonly string[];
  /** The maintainer's switch: on for everyone, and new members start at the 加入 screen. */
  launched: boolean;
  /** The church's invitation code. Private settings; absent means no code is ever right. */
  inviteCode?: string;
  /** No questions on Sundays. Only the fixture backend turns this off, so its flows run the same on any day. */
  sundayRest?: boolean;
}

export function ensureQuizSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS quiz_forms (
      task_date TEXT PRIMARY KEY,
      form_url TEXT NOT NULL,
      form_json TEXT,
      read_at INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS quiz_submissions (
      member_id TEXT NOT NULL,
      task_date TEXT NOT NULL,
      answers_json TEXT NOT NULL,
      score_url TEXT,
      score INTEGER,
      max_score INTEGER,
      review_json TEXT,
      question_count INTEGER NOT NULL,
      submitted_at TEXT NOT NULL,
      PRIMARY KEY (member_id, task_date)
    );
    CREATE TABLE IF NOT EXISTS quiz_send_attempts (
      member_id TEXT NOT NULL,
      task_date TEXT NOT NULL,
      state TEXT NOT NULL CHECK(state IN ('sending', 'uncertain')),
      started_at TEXT NOT NULL,
      PRIMARY KEY (member_id, task_date)
    );
    CREATE TABLE IF NOT EXISTS quiz_members (
      member_id TEXT PRIMARY KEY,
      join_state TEXT NOT NULL CHECK(join_state IN ('legacy', 'pending', 'reading', 'invited')),
      form_name TEXT,
      small_group TEXT,
      updated_at TEXT NOT NULL
    );
  `);
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const shiftDate = (date: string, days: number) => { const value = new Date(`${date}T12:00:00Z`); value.setUTCDate(value.getUTCDate() + days); return value.toISOString().slice(0, 10); };
const weekday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();
export const isQuizDate = (value: unknown): value is string => typeof value === 'string' && DATE.test(value) && !Number.isNaN(Date.parse(`${value}T12:00:00Z`));

interface MemberRow { join_state: JoinState; form_name: string | null; small_group: string | null; }
const memberRow = (db: DatabaseSync, memberId: string) => db.prepare('SELECT join_state, form_name, small_group FROM quiz_members WHERE member_id = ?').get(memberId) as MemberRow | undefined;

function saveMember(db: DatabaseSync, memberId: string, change: Partial<{ joinState: JoinState; name: string; group: string }>, nowIso: string): void {
  const current = memberRow(db, memberId);
  db.prepare(`INSERT INTO quiz_members(member_id, join_state, form_name, small_group, updated_at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(member_id) DO UPDATE SET join_state = excluded.join_state, form_name = excluded.form_name, small_group = excluded.small_group, updated_at = excluded.updated_at`)
    .run(memberId, change.joinState ?? current?.join_state ?? 'legacy', change.name ?? current?.form_name ?? null, change.group ?? current?.small_group ?? null, nowIso);
}

/** What this member sees. With the features off for them, the answer is the app as it always was. */
export function memberAccess(db: DatabaseSync, memberId: string, settings: QuizSettings, isAdministrator: boolean): MemberAccess {
  const tester = settings.testerMemberIds.includes(memberId);
  const on = tester || settings.launched;
  const joinState: JoinState = on ? memberRow(db, memberId)?.join_state ?? 'legacy' : 'legacy';
  const reading = joinState === 'pending' || joinState === 'reading';
  return {
    joinState,
    tabs: reading ? ['reader'] : on ? ['announcements', 'reader', 'quiz', 'progress'] : ['announcements', 'reader', 'progress'],
    quiz: on && !reading,
    previewUpdates: tester || isAdministrator,
    tester,
  };
}

/**
 * A member created after the launch starts at the 加入 screen, when the app signing in has that screen. Before the
 * launch, or from an app without it, nothing is recorded and they are as members always were: an older app shows
 * its three tabs whatever the server says, and would only get refusals.
 */
export function startNewMember(db: DatabaseSync, memberId: string, settings: QuizSettings, nowIso: string, appHasJoinScreen: boolean): void {
  if (settings.launched && appHasJoinScreen) saveMember(db, memberId, { joinState: 'pending' }, nowIso);
}

/** A tester walks through the 加入 screen again on their own account. */
export function replayJoin(db: DatabaseSync, memberId: string, nowIso: string): void {
  saveMember(db, memberId, { joinState: 'pending' }, nowIso);
}

const attempts = new Map<string, number[]>();
const ATTEMPTS = 8, ATTEMPT_WINDOW_MS = 10 * 60_000;
/** Compared in constant time, and a member gets 8 tries in 10 minutes: the code is short. */
export function inviteCodeMatches(settings: QuizSettings, memberId: string, offered: string, nowMs: number): 'ok' | 'wrong' | 'later' {
  const recent = (attempts.get(memberId) ?? []).filter((at) => nowMs - at < ATTEMPT_WINDOW_MS);
  if (recent.length >= ATTEMPTS) { attempts.set(memberId, recent); return 'later'; }
  const expected = Buffer.from(settings.inviteCode?.trim() ?? '', 'utf8');
  const given = Buffer.from(offered.trim(), 'utf8');
  const right = expected.length > 0 && expected.length === given.length && timingSafeEqual(expected, given);
  if (right) { attempts.delete(memberId); return 'ok'; }
  attempts.set(memberId, [...recent, nowMs]);
  return 'wrong';
}

export function validIdentity(name: unknown, group: unknown, groups: readonly string[] = SMALL_GROUPS): { name: string; group: string } | null {
  if (typeof name !== 'string' || typeof group !== 'string') return null;
  const trimmed = name.trim();
  return trimmed.length >= 1 && trimmed.length <= 40 && groups.includes(group) ? { name: trimmed, group } : null;
}

/** The 加入 screen: name, small group, and the code or nothing. The name becomes the member's display name. */
export function joinMember(db: DatabaseSync, memberId: string, identity: { name: string; group: string }, invited: boolean, nowIso: string): void {
  db.prepare('UPDATE members SET display_name = ? WHERE id = ?').run(identity.name, memberId);
  saveMember(db, memberId, { ...identity, joinState: invited ? 'invited' : 'reading' }, nowIso);
}

export function acceptInvite(db: DatabaseSync, memberId: string, nowIso: string): void {
  saveMember(db, memberId, { joinState: 'invited' }, nowIso);
}

export function saveQuizIdentity(db: DatabaseSync, memberId: string, identity: { name: string; group: string }, nowIso: string): void {
  saveMember(db, memberId, identity, nowIso);
}

/**
 * The small groups a member may save: the day's form's own list when it is known (a teacher may add or rename one),
 * otherwise the list the 加入 screen offers.
 */
export function quizGroupOptions(db: DatabaseSync, date: string): readonly string[] {
  const form = parsedForm(formRow(db, date));
  return form?.groupEntry && form.groupOptions.length > 0 ? form.groupOptions : SMALL_GROUPS;
}

export function quizIdentity(db: DatabaseSync, memberId: string): { name: string; group: string | null } {
  const row = memberRow(db, memberId);
  const member = db.prepare('SELECT display_name FROM members WHERE id = ?').get(memberId) as { display_name: string } | undefined;
  return { name: row?.form_name ?? member?.display_name ?? '', group: row?.small_group ?? null };
}

// ── the day's form ──────────────────────────────────────────────────────────────────────────────────────────

interface FormRow { task_date: string; form_url: string; form_json: string | null; read_at: number; }
const formRow = (db: DatabaseSync, date: string) => db.prepare('SELECT task_date, form_url, form_json, read_at FROM quiz_forms WHERE task_date = ?').get(date) as FormRow | undefined;
const parsedForm = (row: FormRow | undefined): QuizForm | null => { try { return row?.form_json ? JSON.parse(row.form_json) as QuizForm : null; } catch { return null; } };

export interface QuizFormListing { date: string; url: string | null; title: string | null; questionCount: number | null; }
export function listQuizForms(db: DatabaseSync, from: string, to: string): QuizFormListing[] {
  const rows = new Map((db.prepare('SELECT task_date, form_url, form_json, read_at FROM quiz_forms WHERE task_date >= ? AND task_date <= ?').all(from, to) as unknown as FormRow[]).map((row) => [row.task_date, row]));
  const days: QuizFormListing[] = [];
  for (let date = from; date <= to; date = shiftDate(date, 1)) {
    if (weekday(date) === 0) continue; // no form on Sundays
    const row = rows.get(date); const form = parsedForm(row);
    days.push({ date, url: row ? `${row.form_url}viewform` : null, title: form ? form.scope || form.title : null, questionCount: form ? form.questions.length : null });
  }
  return days;
}

/** An administrator pastes the day's link; the form is read at once, so a wrong link is refused here and not at answer time. */
export async function setQuizForm(db: DatabaseSync, fetchPage: FormFetch, date: string, pasted: string, now: Date, sundayRest = true): Promise<QuizFormListing | { error: QuizFormError['code'] | 'QUIZ_NO_SUNDAY' }> {
  if (sundayRest && weekday(date) === 0) return { error: 'QUIZ_NO_SUNDAY' };
  let form: QuizForm;
  try { form = await loadForm(fetchPage, pasted); } catch (error) { return { error: error instanceof QuizFormError ? error.code : 'QUIZ_FORM_UNREACHABLE' }; }
  db.prepare(`INSERT INTO quiz_forms(task_date, form_url, form_json, read_at, updated_at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(task_date) DO UPDATE SET form_url = excluded.form_url, form_json = excluded.form_json, read_at = excluded.read_at, updated_at = excluded.updated_at`)
    .run(date, form.baseUrl, JSON.stringify(form), now.getTime(), now.toISOString());
  return { date, url: `${form.baseUrl}viewform`, title: form.scope || form.title, questionCount: form.questions.length };
}

export function removeQuizForm(db: DatabaseSync, date: string): boolean {
  return Number(db.prepare('DELETE FROM quiz_forms WHERE task_date = ?').run(date).changes) > 0;
}

const FORM_FRESH_MS = 5 * 60_000;
/** The teachers may still be editing: a form read more than five minutes ago is read again when someone opens the day. */
async function currentForm(db: DatabaseSync, fetchPage: FormFetch, date: string, now: Date): Promise<QuizForm | null | 'unavailable'> {
  const row = formRow(db, date);
  if (!row) return null;
  const cached = parsedForm(row);
  if (cached && now.getTime() - row.read_at < FORM_FRESH_MS) return cached;
  try {
    const form = await loadForm(fetchPage, `${row.form_url}viewform`);
    db.prepare('UPDATE quiz_forms SET form_json = ?, read_at = ? WHERE task_date = ? AND form_url = ?').run(JSON.stringify(form), now.getTime(), date, row.form_url);
    return form;
  } catch { return cached ?? 'unavailable'; }
}

// ── answers ─────────────────────────────────────────────────────────────────────────────────────────────────

interface SubmissionRow { task_date: string; answers_json: string; score_url: string | null; score: number | null; max_score: number | null; review_json: string | null; question_count: number; }
const submission = (db: DatabaseSync, memberId: string, date: string) => db.prepare('SELECT task_date, answers_json, score_url, score, max_score, review_json, question_count FROM quiz_submissions WHERE member_id = ? AND task_date = ?').get(memberId, date) as SubmissionRow | undefined;

function resultView(row: SubmissionRow): QuizResultView {
  let wrong: QuizResultView['wrong'] = [];
  try { wrong = row.review_json ? JSON.parse(row.review_json) as QuizResultView['wrong'] : []; } catch { wrong = []; }
  return { score: row.score, maxScore: row.max_score, scorePending: row.score === null && row.score_url !== null, questionCount: row.question_count, wrong };
}

function weekView(db: DatabaseSync, memberId: string, date: string): QuizWeekView {
  // Monday to Saturday of the week `date` is in; on a Sunday, the six days just before it.
  const monday = shiftDate(date, weekday(date) === 0 ? -6 : 1 - weekday(date));
  const saturday = shiftDate(monday, 5);
  const forms = new Set((db.prepare('SELECT task_date FROM quiz_forms WHERE task_date >= ? AND task_date <= ?').all(monday, saturday) as Array<{ task_date: string }>).map((row) => row.task_date));
  const sent = new Map((db.prepare('SELECT task_date, score, max_score FROM quiz_submissions WHERE member_id = ? AND task_date >= ? AND task_date <= ?').all(memberId, monday, saturday) as Array<{ task_date: string; score: number | null; max_score: number | null }>).map((row) => [row.task_date, row]));
  const days = Array.from({ length: 6 }, (_, index) => shiftDate(monday, index)).filter((day) => day <= date).map((day) => {
    const row = sent.get(day);
    return { date: day, hasForm: forms.has(day) || Boolean(row), answered: Boolean(row), score: row?.score ?? null, maxScore: row?.max_score ?? null };
  });
  return { days, answeredDays: days.filter((day) => day.answered).length, formDays: days.filter((day) => day.hasForm).length, score: days.reduce((total, day) => total + (day.score ?? 0), 0) };
}

const attempt = (db: DatabaseSync, memberId: string, date: string) => db.prepare('SELECT state FROM quiz_send_attempts WHERE member_id = ? AND task_date = ?').get(memberId, date) as { state: 'sending' | 'uncertain' } | undefined;

const SCORE_RETRY_MS = 60_000;
const scoreTried = new Map<string, number>();
/**
 * Scores the form took but the server could not read at the time (the score page timed out) are read again when the
 * member opens 答題 or the points card, any later day: otherwise that day's 答題積分 would stay empty for good. At
 * most three rows a call, each at most once a minute; the answers are never sent again.
 */
export async function readPendingScores(db: DatabaseSync, fetchPage: FormFetch, memberId: string, now: Date): Promise<void> {
  const rows = db.prepare('SELECT task_date, answers_json, score_url FROM quiz_submissions WHERE member_id = ? AND score IS NULL AND score_url IS NOT NULL ORDER BY task_date DESC LIMIT 3').all(memberId) as Array<{ task_date: string; answers_json: string; score_url: string }>;
  for (const row of rows) {
    const key = `${memberId}|${row.task_date}`;
    if (now.getTime() - (scoreTried.get(key) ?? -Infinity) < SCORE_RETRY_MS) continue;
    scoreTried.set(key, now.getTime());
    // The day's form names the questions; without it the score page's own titles are used.
    const form = parsedForm(formRow(db, row.task_date)) ?? { questions: [] };
    try {
      const score = await readScore(fetchPage, row.score_url, form);
      let sentAnswers: Record<string, string> = {};
      try { sentAnswers = JSON.parse(row.answers_json) as Record<string, string>; } catch { sentAnswers = {}; }
      db.prepare('UPDATE quiz_submissions SET score = ?, max_score = ?, review_json = ? WHERE member_id = ? AND task_date = ? AND score IS NULL').run(score.score, score.maxScore, JSON.stringify(review(form, sentAnswers, score)), memberId, row.task_date);
      scoreTried.delete(key);
    } catch { /* still pending; asked again the next time, a minute or more later */ }
  }
}

export async function quizDay(db: DatabaseSync, fetchPage: FormFetch, memberId: string, date: string, now: Date, sundayRest = true): Promise<QuizDayView> {
  await readPendingScores(db, fetchPage, memberId, now);
  const base = { date, scope: '', questions: [], identity: quizIdentity(db, memberId), groupOptions: [...SMALL_GROUPS] as string[], result: null, sendUncertain: false };
  const sent = submission(db, memberId, date);
  if (sent) {
    const form = parsedForm(formRow(db, date));
    return { ...base, state: 'done', scope: form?.scope ?? '', result: resultView(sent), week: weekView(db, memberId, date) };
  }
  const week = weekView(db, memberId, date);
  if (sundayRest && weekday(date) === 0) return { ...base, state: 'rest', week };
  const form = await currentForm(db, fetchPage, date, now);
  if (form === null) return { ...base, state: 'none', week };
  if (form === 'unavailable') return { ...base, state: 'unavailable', week };
  const formGroups = form.groupEntry && form.groupOptions.length > 0 ? form.groupOptions : null;
  // A saved group the day's form does not list (a teacher renamed it) cannot be sent: the page asks for it again.
  const identity = formGroups && base.identity.group && !formGroups.includes(base.identity.group) ? { ...base.identity, group: null } : base.identity;
  return {
    ...base, state: 'open', scope: form.scope, identity,
    questions: form.questions.map((question) => ({ ...question, required: question.required === true })),
    groupOptions: formGroups ?? base.groupOptions, week,
    // A row still marked as sending while nothing is in flight is a send the server did not see the end of.
    sendUncertain: Boolean(attempt(db, memberId, date)) && !sending.has(`${memberId}|${date}`),
  };
}

function review(form: Pick<QuizForm, 'questions'>, answers: Readonly<Record<string, string>>, score: QuizScore): QuizResultView['wrong'] {
  return score.items.filter((item) => item.points < item.maxPoints).map((item) => {
    const question = form.questions.find((candidate) => candidate.id === item.id);
    return { title: question?.title ?? item.title, options: question?.options ?? [], chosen: item.chosen ?? (item.id ? answers[item.id] ?? null : null), correct: item.correct };
  });
}

const sending = new Set<string>();
export type QuizSubmitError = 'QUIZ_NOT_OPEN' | 'QUIZ_GROUP_REQUIRED' | 'QUIZ_ANSWERS_INVALID' | 'QUIZ_REQUIRED_MISSING' | 'QUIZ_SUBMIT_IN_PROGRESS' | 'QUIZ_SUBMIT_FAILED' | 'QUIZ_SUBMIT_UNCERTAIN';

/**
 * Sends the member's answers to the day's form. A failure is always reported, in one of two ways:
 *   QUIZ_SUBMIT_FAILED    — the form did not take it; 重送 is safe.
 *   QUIZ_SUBMIT_UNCERTAIN — the answers left and no reply came back; the form may hold them. Nothing is sent again
 *                           until the member asks for it (`resend`), told that the form may then hold two.
 * Answers the form is known to have taken are kept, and asking again only reads the score.
 * `missing` lists the numbers (1-based, the form's order) of required questions left unanswered.
 */
export async function submitQuiz(db: DatabaseSync, fetchPage: FormFetch, memberId: string, date: string, answers: unknown, now: Date, sundayRest = true, resend = false): Promise<QuizResultView | { error: QuizSubmitError; missing?: number[] }> {
  const key = `${memberId}|${date}`;
  if (sending.has(key)) return { error: 'QUIZ_SUBMIT_IN_PROGRESS' };
  sending.add(key);
  try {
    const row = formRow(db, date); const stored = parsedForm(row);
    const existing = submission(db, memberId, date);
    if (existing) {
      if (existing.score === null && existing.score_url && stored) {
        try {
          const score = await readScore(fetchPage, existing.score_url, stored);
          let sentAnswers: Record<string, string> = {};
          try { sentAnswers = JSON.parse(existing.answers_json) as Record<string, string>; } catch { sentAnswers = {}; }
          db.prepare('UPDATE quiz_submissions SET score = ?, max_score = ?, review_json = ? WHERE member_id = ? AND task_date = ?').run(score.score, score.maxScore, JSON.stringify(review(stored, sentAnswers, score)), memberId, date);
        } catch { /* still pending; the answer stays as sent */ }
      }
      return resultView(submission(db, memberId, date)!);
    }
    if (!row || (sundayRest && weekday(date) === 0)) return { error: 'QUIZ_NOT_OPEN' };
    const identity = quizIdentity(db, memberId);
    if (!identity.name || !identity.group) return { error: 'QUIZ_GROUP_REQUIRED' };
    const form = await currentForm(db, fetchPage, date, now);
    if (!form || form === 'unavailable') return { error: 'QUIZ_SUBMIT_FAILED' };
    if (form.groupEntry && !form.groupOptions.includes(identity.group)) return { error: 'QUIZ_GROUP_REQUIRED' };
    const given = answers && typeof answers === 'object' && !Array.isArray(answers) ? answers as Record<string, unknown> : null;
    const clean: Record<string, string> = {};
    for (const [id, answer] of Object.entries(given ?? {})) {
      const question = form.questions.find((candidate) => candidate.id === id);
      if (!question || typeof answer !== 'string' || !question.options.includes(answer)) return { error: 'QUIZ_ANSWERS_INVALID' };
      clean[id] = answer;
    }
    if (!given || Object.keys(clean).length === 0) return { error: 'QUIZ_ANSWERS_INVALID' };
    // Google sends the form back when a required question is empty; said here, with which ones, before anything is sent.
    const missing = form.questions.flatMap((question, index) => question.required && clean[question.id] === undefined ? [index + 1] : []);
    if (missing.length > 0) return { error: 'QUIZ_REQUIRED_MISSING', missing };
    if (attempt(db, memberId, date) && !resend) return { error: 'QUIZ_SUBMIT_UNCERTAIN' };
    // Written before the POST: whatever happens next, a send whose end nobody saw is known.
    db.prepare(`INSERT INTO quiz_send_attempts(member_id, task_date, state, started_at) VALUES (?, ?, 'sending', ?)
      ON CONFLICT(member_id, task_date) DO UPDATE SET state = 'sending', started_at = excluded.started_at`).run(memberId, date, now.toISOString());
    let link: string | null;
    try { link = await sendFormResponse(fetchPage, form, { name: identity.name, group: identity.group }, clean); } catch (error) {
      if (error instanceof QuizFormError && error.code === 'QUIZ_SUBMIT_REJECTED') {
        db.prepare('DELETE FROM quiz_send_attempts WHERE member_id = ? AND task_date = ?').run(memberId, date);
        return { error: 'QUIZ_SUBMIT_FAILED' };
      }
      db.prepare("UPDATE quiz_send_attempts SET state = 'uncertain' WHERE member_id = ? AND task_date = ?").run(memberId, date);
      return { error: 'QUIZ_SUBMIT_UNCERTAIN' };
    }
    // The form has the answer now: record it before reading the score, so a failed read never sends twice.
    db.prepare('INSERT INTO quiz_submissions(member_id, task_date, answers_json, score_url, question_count, submitted_at) VALUES (?, ?, ?, ?, ?, ?)').run(memberId, date, JSON.stringify(clean), link, form.questions.length, now.toISOString());
    db.prepare('DELETE FROM quiz_send_attempts WHERE member_id = ? AND task_date = ?').run(memberId, date);
    if (link) {
      try {
        const score = await readScore(fetchPage, link, form);
        db.prepare('UPDATE quiz_submissions SET score = ?, max_score = ?, review_json = ? WHERE member_id = ? AND task_date = ?').run(score.score, score.maxScore, JSON.stringify(review(form, clean, score)), memberId, date);
      } catch { /* reported as scorePending */ }
    }
    return resultView(submission(db, memberId, date)!);
  } finally { sending.delete(key); }
}

// ── numbers ─────────────────────────────────────────────────────────────────────────────────────────────────

/** 讀經積分 and 答題積分 for one month, side by side and never added together. */
export function quizMonthSummary(db: DatabaseSync, memberId: string, month: string, today: string): QuizMonthSummary | null {
  if (!MONTH.test(month) || month > today.slice(0, 7)) return null;
  const from = `${month}-01`, to = month === today.slice(0, 7) ? today : `${month}-31`;
  const reading = db.prepare('SELECT COALESCE(SUM(amount), 0) AS total FROM daily_point_entitlements WHERE member_id = ? AND active = 1 AND task_date >= ? AND task_date <= ?').get(memberId, from, to) as { total: number };
  const quiz = db.prepare('SELECT COALESCE(SUM(score), 0) AS total, COUNT(*) AS days FROM quiz_submissions WHERE member_id = ? AND task_date >= ? AND task_date <= ?').get(memberId, from, to) as { total: number; days: number };
  const forms = db.prepare(`SELECT COUNT(*) AS days FROM (SELECT task_date FROM quiz_forms WHERE task_date >= ? AND task_date <= ?
    UNION SELECT task_date FROM quiz_submissions WHERE member_id = ? AND task_date >= ? AND task_date <= ?)`).get(from, to, memberId, from, to) as { days: number };
  return { month, readingPoints: Number(reading.total), quizPoints: Number(quiz.total), quizDays: Number(quiz.days), formDays: Number(forms.days) };
}

/**
 * 全教會一起答題: how many members answered each day. Only members with the code count: an account from before,
 * or one that joined with it; a member reading without a code is never in the number.
 */
export function quizAnswerersByDate(db: DatabaseSync, from: string, to: string, scope: Congregation = 'main'): Map<string, number> {
  // 主堂 is the whole church; 青少 leaves out the members who chose 主堂 (server/congregation.ts), as its readers did.
  const rows = db.prepare(`SELECT s.task_date AS date, COUNT(*) AS answerers FROM quiz_submissions s JOIN members m ON m.id = s.member_id
    WHERE s.task_date >= ? AND s.task_date <= ? AND (m.disabled_at IS NULL OR m.disabled_at = 0) AND ${countsFor(scope, 'm')}
      AND NOT EXISTS (SELECT 1 FROM quiz_members q WHERE q.member_id = s.member_id AND q.join_state IN ('pending', 'reading'))
    GROUP BY s.task_date`).all(from, to) as Array<{ date: string; answerers: number }>;
  return new Map(rows.map((row) => [row.date, Number(row.answerers)]));
}

/** Whether today still waits for this member's answer (the red dot on 答題). */
export function quizWaiting(db: DatabaseSync, memberId: string, date: string, sundayRest = true): boolean {
  return !(sundayRest && weekday(date) === 0) && Boolean(formRow(db, date)) && !submission(db, memberId, date);
}
