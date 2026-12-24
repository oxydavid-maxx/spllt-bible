import type { DatabaseSync } from 'node:sqlite';
import { QUIZ_ANSWERS_MEAN_POSTED, type QuizDayStatus, type QuizLinkView, type QuizPointsMonth } from '../src/domain/quiz';
import { readReadingDays, totalEarned } from './gamification';
import { formBaseUrl, isShortFormLink, type FormFetch } from './quizForm';

/**
 * 答題 2027 (光佑 2026-12-24): the church's Google Form is the only system. The app opens it and adds up what it holds.
 *
 * An Apps Script in the owner's account (tools/quiz/quiz-responses.gs) reads the forms in the church's shared folder
 * and sends them here: the form's date, its answer link, and each response's name, small group and score. An answer
 * given from LINE and one given from the app are the same row, so somebody without the app counts all the same.
 *
 * - A form is known when it is in the folder and open when its link is posted in the LINE 公布欄 group. When the bot
 *   missed that post, QUIZ_ANSWERS_MEAN_POSTED answers say it was posted (光佑 2026-12-24「這樣算是 fall back」).
 * - One rule for 「我」: the name and small group on the form are the ones on 我的帳戶.
 * - The same person twice on one form: the first answer counts. A late answer counts on the form's own day.
 * - Names stay on this server. The app is sent the member's own scores, a group's sum and the church's head count.
 */
export interface QuizFormPush {
  formId: string; date: string; title: string; publicUrl: string;
  /** Google's own prefilled link with NAME_MARK and a group in it; null when the form has no such questions. */
  prefillUrl: string | null; groups: string[];
  responses: Array<{ id: string; name: string; group: string; score: number | null; maxScore: number | null; at: string }>;
}
export const NAME_MARK = '__NAME__';
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const nameKey = (name: string) => name.normalize('NFKC').replace(/\s+/g, '').toLowerCase();

export function ensureQuizResponsesSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS church_forms (
      form_id TEXT PRIMARY KEY,
      task_date TEXT NOT NULL,
      title TEXT NOT NULL,
      public_url TEXT NOT NULL,
      prefill_url TEXT,
      groups_json TEXT NOT NULL,
      synced_at TEXT NOT NULL,
      posted_at TEXT,
      posted_by TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_church_forms_date ON church_forms(task_date);
    CREATE TABLE IF NOT EXISTS church_answers (
      form_id TEXT NOT NULL,
      response_id TEXT NOT NULL,
      task_date TEXT NOT NULL,
      name_key TEXT NOT NULL,
      name TEXT NOT NULL,
      small_group TEXT NOT NULL,
      score INTEGER,
      max_score INTEGER,
      answered_at TEXT NOT NULL,
      PRIMARY KEY (form_id, response_id)
    );
    CREATE INDEX IF NOT EXISTS idx_church_answers_person ON church_answers(name_key, small_group, task_date);
    CREATE INDEX IF NOT EXISTS idx_church_answers_date ON church_answers(task_date);
    CREATE TABLE IF NOT EXISTS church_posts (
      public_url TEXT PRIMARY KEY,
      posted_at TEXT NOT NULL
    );
  `);
}

const text = (value: unknown, limit: number): string | null => typeof value === 'string' && value.trim() ? value.trim().slice(0, limit) : null;
const points = (value: unknown): number | null => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;

/** One form as the script sent it, or null when any part of it cannot be trusted. */
export function readQuizFormPush(body: unknown): QuizFormPush | null {
  const form = body as Partial<Record<keyof QuizFormPush, unknown>> | null;
  const formId = text(form?.formId, 200), title = text(form?.title, 200), date = text(form?.date, 10);
  const publicUrl = typeof form?.publicUrl === 'string' ? formBaseUrl(form.publicUrl) : null;
  if (!form || !formId || !title || !date || !DATE.test(date) || !publicUrl || !Array.isArray(form.responses) || form.responses.length > 5000) return null;
  const responses: QuizFormPush['responses'] = [];
  for (const item of form.responses as Array<Record<string, unknown>>) {
    const id = text(item?.id, 300), name = text(item?.name, 80), at = text(item?.at, 40);
    if (!id || !name || !at || Number.isNaN(Date.parse(at))) return null;
    responses.push({ id, name, group: text(item.group, 80) ?? '', score: points(item.score), maxScore: points(item.maxScore), at });
  }
  const prefill = typeof form.prefillUrl === 'string' && form.prefillUrl.includes(NAME_MARK) && formBaseUrl(form.prefillUrl) === publicUrl ? form.prefillUrl : null;
  return { formId, title, date, publicUrl, prefillUrl: prefill, responses,
    groups: Array.isArray(form.groups) ? form.groups.flatMap((group) => text(group, 80) ?? []).slice(0, 200) : [] };
}

/** Keeps a form and its answers. `complete` sends the whole form: an answer deleted there is dropped here too. */
export function applyQuizForm(db: DatabaseSync, form: QuizFormPush, complete: boolean, now: Date): { answers: number; opened: 'answers' | null } {
  const at = now.toISOString();
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(`INSERT INTO church_forms(form_id, task_date, title, public_url, prefill_url, groups_json, synced_at) VALUES(?,?,?,?,?,?,?)
      ON CONFLICT(form_id) DO UPDATE SET task_date=excluded.task_date, title=excluded.title, public_url=excluded.public_url,
        prefill_url=excluded.prefill_url, groups_json=excluded.groups_json, synced_at=excluded.synced_at`)
      .run(form.formId, form.date, form.title, form.publicUrl, form.prefillUrl, JSON.stringify(form.groups), at);
    if (complete) db.prepare('DELETE FROM church_answers WHERE form_id = ?').run(form.formId);
    else db.prepare('UPDATE church_answers SET task_date = ? WHERE form_id = ? AND task_date <> ?').run(form.date, form.formId, form.date);
    const keep = db.prepare('INSERT OR REPLACE INTO church_answers(form_id, response_id, task_date, name_key, name, small_group, score, max_score, answered_at) VALUES(?,?,?,?,?,?,?,?,?)');
    for (const answer of form.responses) keep.run(form.formId, answer.id, form.date, nameKey(answer.name), answer.name, answer.group, answer.score, answer.maxScore, new Date(answer.at).toISOString());
    const posted = db.prepare('SELECT posted_at FROM church_posts WHERE public_url = ?').get(form.publicUrl) as { posted_at: string } | undefined;
    if (posted) db.prepare("UPDATE church_forms SET posted_at = ?, posted_by = 'line' WHERE form_id = ? AND (posted_at IS NULL OR posted_by = 'answers')").run(posted.posted_at, form.formId);
    const answers = Number((db.prepare('SELECT COUNT(*) AS n FROM church_answers WHERE form_id = ?').get(form.formId) as { n: number }).n);
    const opened = answers >= QUIZ_ANSWERS_MEAN_POSTED
      && Number(db.prepare("UPDATE church_forms SET posted_at = ?, posted_by = 'answers' WHERE form_id = ? AND posted_at IS NULL").run(at, form.formId).changes) > 0;
    db.exec('COMMIT');
    return { answers, opened: opened ? 'answers' : null };
  } catch (error) { db.exec('ROLLBACK'); throw error; }
}

const LINK = /https:\/\/(?:forms\.gle\/[\w-]+|docs\.google\.com\/forms\/d\/e\/[\w-]+[^\s]*)/g;
/** Every form link in a 公布欄 message, as the address members answer at. A short link is followed once. */
export async function formLinksIn(message: string, fetchPage: FormFetch): Promise<string[]> {
  const found = new Set<string>();
  for (const link of message.match(LINK) ?? []) {
    let target = link;
    if (isShortFormLink(link)) {
      try { target = (await fetchPage(link, { redirect: 'follow', signal: AbortSignal.timeout(15_000) })).url; } catch { continue; }
    }
    const base = formBaseUrl(target);
    if (base) found.add(base);
  }
  return [...found];
}

/** The link was posted: the form opens now, or as soon as the script has seen it in the folder. */
export function markPosted(db: DatabaseSync, publicUrl: string, at: Date): 'opened' | 'waiting' {
  db.prepare('INSERT OR IGNORE INTO church_posts(public_url, posted_at) VALUES(?, ?)').run(publicUrl, at.toISOString());
  const changed = db.prepare("UPDATE church_forms SET posted_at = ?, posted_by = 'line' WHERE public_url = ? AND (posted_at IS NULL OR posted_by = 'answers')").run(at.toISOString(), publicUrl);
  return Number(changed.changes) > 0 || db.prepare('SELECT 1 FROM church_forms WHERE public_url = ?').get(publicUrl) ? 'opened' : 'waiting';
}

interface Me { name: string; group: string | null }
interface FormRow { form_id: string; task_date: string; public_url: string; prefill_url: string | null; groups_json: string }
/** The day's open form: the one posted last, when a corrected form was posted for the same day. */
const openForm = (db: DatabaseSync, date: string) => db.prepare('SELECT form_id, task_date, public_url, prefill_url, groups_json FROM church_forms WHERE task_date = ? AND posted_at IS NOT NULL ORDER BY posted_at DESC, form_id LIMIT 1').get(date) as FormRow | undefined;

/** The form with the member's name and small group filled in. A group the form does not list is left for them to choose. */
export function prefilledLink(form: Pick<FormRow, 'public_url' | 'prefill_url' | 'groups_json'>, me: Me): string {
  if (!form.prefill_url) return `${form.public_url}viewform`;
  const url = new URL(form.prefill_url);
  const groups = JSON.parse(form.groups_json) as string[];
  for (const [key, value] of [...url.searchParams]) {
    if (value === NAME_MARK) url.searchParams.set(key, me.name);
    else if (key.startsWith('entry.') && groups.includes(value)) { if (me.group && groups.includes(me.group)) url.searchParams.set(key, me.group); else url.searchParams.delete(key); }
  }
  return url.toString();
}

/**
 * Each person's answer on each day. One person is one name in one small group; their first answer of the day counts, and
 * on a day with two open forms the corrected one's answer is used when they gave one.
 */
const ANSWERS = `SELECT a.task_date, a.name_key, a.small_group, a.score, a.max_score,
    ROW_NUMBER() OVER (PARTITION BY a.task_date, a.name_key, a.small_group ORDER BY f.posted_at DESC, a.form_id, a.answered_at, a.response_id) AS turn
  FROM church_answers a JOIN church_forms f ON f.form_id = a.form_id
  WHERE f.posted_at IS NOT NULL AND a.task_date >= ? AND a.task_date <= ?`;

/** A day on the reader's 答題: closed until the form is posted, then the link, then the score once the form has it. */
export function quizLinkView(db: DatabaseSync, me: Me, date: string, today: string): QuizLinkView {
  const form = date <= today ? openForm(db, date) : undefined;
  if (!form) return { date, status: 'none', url: null, score: null, maxScore: null };
  const mine = me.group ? db.prepare(`SELECT score, max_score FROM (${ANSWERS} AND a.name_key = ? AND a.small_group = ?) WHERE turn = 1`)
    .get(date, date, nameKey(me.name), me.group) as { score: number | null; max_score: number | null } | undefined : undefined;
  return { date, status: mine ? 'answered' : 'open', url: prefilledLink(form, me), score: mine?.score ?? null, maxScore: mine?.max_score ?? null };
}

/** 積分 → 答題: my days and points, my small group's points, and how many people in the church answered each day. */
export function quizPointsMonth(db: DatabaseSync, memberId: string, me: Me, month: string, today: string): QuizPointsMonth | null {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month > today.slice(0, 7)) return null;
  const first = `${month}-01`, last = `${month}-31`;
  const mine = new Map((me.group ? db.prepare(`SELECT task_date, score FROM (${ANSWERS} AND a.name_key = ? AND a.small_group = ?) WHERE turn = 1`)
    .all(first, last, nameKey(me.name), me.group) as Array<{ task_date: string; score: number | null }> : []).map((row) => [row.task_date, row.score]));
  const days: Record<string, { status: QuizDayStatus; score: number | null }> = {};
  for (const { task_date: date } of db.prepare('SELECT DISTINCT task_date FROM church_forms WHERE posted_at IS NOT NULL AND task_date >= ? AND task_date <= ? ORDER BY task_date').all(first, last < today ? last : today) as Array<{ task_date: string }>) {
    days[date] = mine.has(date) ? { status: 'answered', score: mine.get(date) ?? null } : { status: 'open', score: null };
  }
  const year = `${month.slice(0, 4)}-01-01`;
  const total = (where: string, ...values: string[]) => Number((db.prepare(`SELECT COALESCE(SUM(score), 0) AS n FROM (${ANSWERS} ${where}) WHERE turn = 1`).get(year, today, ...values) as { n: number }).n);
  const church = (db.prepare(`SELECT task_date AS date, COUNT(*) AS people FROM (${ANSWERS}) WHERE turn = 1 GROUP BY task_date ORDER BY task_date`).all(first, last) as Array<{ date: string; people: number }>)
    .map((row) => ({ date: row.date, people: Number(row.people) }));
  return { month, today, group: me.group, days, church,
    myPoints: me.group ? total('AND a.name_key = ? AND a.small_group = ?', nameKey(me.name), me.group) : 0,
    groupPoints: me.group ? total('AND a.small_group = ?', me.group) : null,
    reading: readingMonth(db, memberId, me.group, month, today) };
}

/** 讀經積分 is what it always was (server/gamification.ts); the group's is its members' in the app added up. */
function readingMonth(db: DatabaseSync, memberId: string, group: string | null, month: string, today: string): QuizPointsMonth['reading'] {
  const devotions = new Set((db.prepare('SELECT task_date FROM devotion_completions WHERE member_id = ? AND task_date >= ? AND task_date <= ?').all(memberId, `${month}-01`, `${month}-31`) as Array<{ task_date: string }>).map((row) => row.task_date));
  const read = readReadingDays(db, `${month}-01`, `${month}-31`, today, memberId).filter((day) => day.status === 'COMPLETED');
  const group_ = group ? db.prepare(`SELECT COALESCE(SUM(e.amount), 0) AS n FROM daily_point_entitlements e JOIN quiz_members q ON q.member_id = e.member_id JOIN members m ON m.id = e.member_id
    WHERE q.small_group = ? AND e.active = 1 AND (m.disabled_at IS NULL OR m.disabled_at = 0)`).get(group) as { n: number } : null;
  return { myPoints: totalEarned(db, memberId), groupPoints: group_ ? Number(group_.n) : null, devotions: devotions.size,
    days: Object.fromEntries(read.map((day) => [day.taskDate, { devotion: devotions.has(day.taskDate) }])) };
}

export interface QuizStatsRow { group: string; name: string; days: number; points: number }
/** 答題統計 for the small-group leaders' sheet: everyone on the forms, with the app or without it, by small group. */
export function quizStats(db: DatabaseSync, year: string, today: string): QuizStatsRow[] {
  return (db.prepare(`SELECT small_group AS grp, MAX(name) AS name, COUNT(*) AS days, COALESCE(SUM(score), 0) AS points
    FROM (SELECT t.*, (SELECT name FROM church_answers n WHERE n.name_key = t.name_key AND n.small_group = t.small_group ORDER BY n.answered_at DESC LIMIT 1) AS name FROM (${ANSWERS}) t WHERE t.turn = 1)
    GROUP BY small_group, name_key ORDER BY small_group, points DESC, name`).all(`${year}-01-01`, today) as Array<{ grp: string; name: string; days: number; points: number }>)
    .map((row) => ({ group: row.grp, name: row.name, days: Number(row.days), points: Number(row.points) }));
}

/** Asks the owner's script to read one day's form now. One ask at a time per day, and at most one every ten seconds. */
export function createQuizRefresh(ask: ((date: string) => Promise<void>) | undefined, now: () => Date): (date: string) => Promise<void> {
  const last = new Map<string, { at: number; done: Promise<void> }>();
  return (date) => {
    if (!ask) return Promise.resolve();
    const before = last.get(date);
    if (before && now().getTime() - before.at < 10_000) return before.done;
    const done = ask(date).catch(() => undefined);
    last.set(date, { at: now().getTime(), done });
    return done;
  };
}
