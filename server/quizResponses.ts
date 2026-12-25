import { createHash, createHmac, randomBytes } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { groupLabel, QUIZ_ANSWERS_MEAN_POSTED, YOUTH_GROUP, type DayPeople, type DayPoints, type QuizDayStatus, type QuizFriend, type QuizLinkView, type QuizPointsMonth } from '../src/domain/quiz';
import { readReadingDays, totalEarned } from './gamification';
import type { FormerIdentity } from './quiz';
import { formBaseUrl, linkToFollow, loadForm, parseFormPage, type FormFetch } from './quizForm';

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
export const nameKey = (name: string) => name.normalize('NFKC').replace(/\s+/g, '').toLowerCase();
/** 「豐盛」 on last year's form and in the app is 「豐盛小組」 on this year's. */
export const groupKey = (group: string) => { const plain = groupLabel(group.normalize('NFKC').replace(/\s+/g, '')); return plain.replace(/小組$/, '') || plain; };

/** Whether anybody of this name answered that day, whichever small group they chose. */
export const someoneAnswered = (db: DatabaseSync, name: string, date: string): boolean => db.prepare('SELECT 1 FROM church_answers WHERE task_date = ? AND name_key = ?').get(date, nameKey(name)) !== undefined;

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
    -- 小組樹上的位置：先來後到，給了就不換、離開也不給別人 (光佑 2026-12-25「多一個人就多一枝」)。
    CREATE TABLE IF NOT EXISTS group_places (
      group_key TEXT NOT NULL,
      place INTEGER NOT NULL,
      member_id TEXT NOT NULL,
      PRIMARY KEY (group_key, place),
      UNIQUE (group_key, member_id)
    );
    CREATE TABLE IF NOT EXISTS church_answers (
      form_id TEXT NOT NULL,
      response_id TEXT NOT NULL,
      task_date TEXT NOT NULL,
      name_key TEXT NOT NULL,
      name TEXT NOT NULL,
      small_group TEXT NOT NULL,
      group_key TEXT NOT NULL DEFAULT '',
      score INTEGER,
      max_score INTEGER,
      answered_at TEXT NOT NULL,
      PRIMARY KEY (form_id, response_id)
    );
    CREATE INDEX IF NOT EXISTS idx_church_answers_date ON church_answers(task_date);
    CREATE TABLE IF NOT EXISTS church_posts (
      public_url TEXT PRIMARY KEY,
      posted_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS tester_retakes (member_id TEXT NOT NULL, task_date TEXT NOT NULL, name_key TEXT NOT NULL, group_key TEXT NOT NULL, after TEXT NOT NULL, PRIMARY KEY (task_date, name_key, group_key));
    CREATE TABLE IF NOT EXISTS church_facts (name TEXT PRIMARY KEY, value TEXT NOT NULL);
  `);
  // The first trial database (2026-12-24) has no group_key.
  if (!db.prepare("SELECT 1 FROM pragma_table_info('church_answers') WHERE name = 'group_key'").get()) db.exec("ALTER TABLE church_answers ADD COLUMN group_key TEXT NOT NULL DEFAULT ''");
  const fill = db.prepare('UPDATE church_answers SET group_key = ? WHERE small_group = ? AND group_key = \'\'');
  for (const { small_group: group } of db.prepare("SELECT DISTINCT small_group FROM church_answers WHERE group_key = '' AND small_group <> ''").all() as Array<{ small_group: string }>) fill.run(groupKey(group), group);
  // 「青少」 became 青年部: rows kept under the old key follow.
  const rekey = db.prepare('UPDATE church_answers SET group_key = ? WHERE group_key = ?');
  for (const { group_key: key } of db.prepare("SELECT DISTINCT group_key FROM church_answers WHERE group_key <> ''").all() as Array<{ group_key: string }>) if (groupKey(key) !== key) rekey.run(groupKey(key), key);
  // What the form itself says, read once from its own page (readFormFacts): the 讀經進度 answer to fill in, and whether Google wants a sign-in.
  for (const column of ['read_entry TEXT', 'sign_in INTEGER', 'facts_at TEXT', 'first_posted_at TEXT']) if (!db.prepare("SELECT 1 FROM pragma_table_info('church_forms') WHERE name = ?").get(column.split(' ')[0])) db.exec(`ALTER TABLE church_forms ADD COLUMN ${column}`);
  db.exec(`DROP INDEX IF EXISTS idx_church_answers_person;
    CREATE INDEX IF NOT EXISTS idx_church_answers_me ON church_answers(name_key, group_key, task_date);
    CREATE INDEX IF NOT EXISTS idx_church_answers_group ON church_answers(group_key, task_date);`);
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
    // Opened from its LINE link before the script could see it (openFromLink): the real form takes its place.
    db.prepare('DELETE FROM church_forms WHERE public_url = ? AND form_id <> ?').run(form.publicUrl, form.formId);
    db.prepare(`INSERT INTO church_forms(form_id, task_date, title, public_url, prefill_url, groups_json, synced_at) VALUES(?,?,?,?,?,?,?)
      ON CONFLICT(form_id) DO UPDATE SET task_date=excluded.task_date, title=excluded.title, public_url=excluded.public_url,
        prefill_url=excluded.prefill_url, groups_json=excluded.groups_json, synced_at=excluded.synced_at`)
      .run(form.formId, form.date, form.title, form.publicUrl, form.prefillUrl, JSON.stringify(form.groups), at);
    if (complete) db.prepare('DELETE FROM church_answers WHERE form_id = ?').run(form.formId);
    else db.prepare('UPDATE church_answers SET task_date = ? WHERE form_id = ? AND task_date <> ?').run(form.date, form.formId, form.date);
    const keep = db.prepare('INSERT OR REPLACE INTO church_answers(form_id, response_id, task_date, name_key, name, small_group, group_key, score, max_score, answered_at) VALUES(?,?,?,?,?,?,?,?,?,?)');
    for (const answer of form.responses) keep.run(form.formId, answer.id, form.date, nameKey(answer.name), answer.name, answer.group, groupKey(answer.group), answer.score, answer.maxScore, new Date(answer.at).toISOString());
    const posted = db.prepare('SELECT posted_at FROM church_posts WHERE public_url = ?').get(form.publicUrl) as { posted_at: string } | undefined;
    if (posted) db.prepare("UPDATE church_forms SET posted_at = ?, posted_by = 'line' WHERE form_id = ? AND (posted_at IS NULL OR posted_by = 'answers')").run(posted.posted_at, form.formId);
    if (posted) db.prepare('UPDATE church_forms SET first_posted_at = COALESCE(first_posted_at, ?) WHERE form_id = ?').run(posted.posted_at, form.formId);
    const answers = Number((db.prepare("SELECT COUNT(DISTINCT name_key || '|' || group_key) AS n FROM church_answers WHERE form_id = ?").get(form.formId) as { n: number }).n);
    const opened = answers >= QUIZ_ANSWERS_MEAN_POSTED
      && Number(db.prepare("UPDATE church_forms SET posted_at = ?, posted_by = 'answers' WHERE form_id = ? AND posted_at IS NULL").run(at, form.formId).changes) > 0;
    db.exec('COMMIT');
    return { answers, opened: opened ? 'answers' : null };
  } catch (error) { db.exec('ROLLBACK'); throw error; }
}

const LINK = /https:\/\/(?:forms\.gle\/[\w-]+|docs\.google\.com\/forms\/(?:u\/\d+\/)?d\/(?:e\/)?[\w-]+[^\s]*)/g;
/** Every form link in a 公布欄 message, as the address members answer at. A short link is followed; when that fails, once more. */
export async function formLinksIn(message: string, fetchPage: FormFetch): Promise<string[]> {
  const found = new Set<string>();
  for (const link of message.match(LINK) ?? []) {
    const follow = linkToFollow(link);
    let base = follow ? null : formBaseUrl(link);
    for (let turn = 0; follow && !base && turn < 2; turn += 1) {
      try { base = formBaseUrl((await fetchPage(follow, { redirect: 'follow', signal: AbortSignal.timeout(15_000) })).url); } catch { /* asked once more */ }
    }
    if (base) found.add(base);
  }
  return [...found];
}

/** The link was posted: the form opens now, or as soon as the script has seen it in the folder. A link posted again counts from then. */
export function markPosted(db: DatabaseSync, publicUrl: string, at: Date): 'opened' | 'waiting' {
  const iso = at.toISOString();
  db.prepare('INSERT INTO church_posts(public_url, posted_at) VALUES(?, ?) ON CONFLICT(public_url) DO UPDATE SET posted_at = MAX(posted_at, excluded.posted_at)').run(publicUrl, iso);
  db.prepare("UPDATE church_forms SET posted_at = ?, posted_by = 'line' WHERE public_url = ? AND (posted_at IS NULL OR posted_by = 'answers' OR posted_at < ?)").run(iso, publicUrl, iso);
  // Posting the same link again moves posted_at; the first time stays.
  db.prepare('UPDATE church_forms SET first_posted_at = COALESCE(first_posted_at, ?) WHERE public_url = ?').run(iso, publicUrl);
  years.delete(db);
  return db.prepare('SELECT 1 FROM church_forms WHERE public_url = ?').get(publicUrl) ? 'opened' : 'waiting';
}

/** 「2027 01/02 讀經答題」「2027/1/2」「20270102」; the script reads titles the same way (tools/quiz). */
export function titleDate(title: string): string | null {
  const match = /^\s*(20\d\d)\s*[/.\-年 ]?\s*(\d{1,2})\s*[/.\-月]\s*(\d{1,2})/.exec(title) ?? /^\s*(20\d\d)(\d\d)(\d\d)/.exec(title);
  return match ? `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}` : null;
}

/**
 * A quiz posted in LINE that the script cannot see (made in somebody's own Drive): members can still answer it, so it
 * opens; its scores cannot be read, and the owner is told. Anything without a name, a small group and a date in its
 * title (a sign-up form, a survey) is not a quiz and stays out.
 */
export async function openFromLink(db: DatabaseSync, publicUrl: string, fetchPage: FormFetch, at: Date): Promise<string | null> {
  const form = await loadForm(fetchPage, `${publicUrl}viewform`);
  const date = titleDate(form.title);
  if (!date || !form.nameEntry || !form.groupEntry || form.groupOptions.length === 0) return null;
  const prefill = `${publicUrl}viewform?usp=pp_url&entry.${form.nameEntry}=${NAME_MARK}&entry.${form.groupEntry}=${encodeURIComponent(form.groupOptions[0])}`;
  if (db.prepare('SELECT 1 FROM church_forms WHERE public_url = ?').get(publicUrl)) return null;
  applyQuizForm(db, { formId: `line:${publicUrl}`, title: form.title, date, publicUrl, prefillUrl: prefill, groups: [...form.groupOptions], responses: [] }, false, at);
  return date;
}

interface Me { name: string; group: string | null; former?: readonly FormerIdentity[] }
interface FormRow { form_id: string; task_date: string; public_url: string; prefill_url: string | null; groups_json: string; read_entry: string | null; sign_in: number | null; facts_at: string | null }
/** The day's open form: the one posted last, when a corrected form was posted. A link in LINE beats a form its answers opened. */
const LATEST = "(f.posted_by = 'line') DESC, f.posted_at DESC, f.form_id";
const openForm = (db: DatabaseSync, date: string) => db.prepare('SELECT form_id, task_date, public_url, prefill_url, groups_json, read_entry, sign_in, facts_at FROM church_forms f WHERE task_date = ? AND posted_at IS NOT NULL ORDER BY ' + LATEST + ' LIMIT 1').get(date) as FormRow | undefined;

/**
 * The form's own option for a member's small group: the same words first. 青年部 stands for several options on a form that
 * still lists them (青少, [青年] …): 青少 is the one the church answers under, and with no such option the member chooses.
 */
export function optionFor(options: readonly string[], group: string): string | undefined {
  if (options.includes(group)) return group;
  const same = options.filter((option) => groupKey(option) === groupKey(group));
  return same.length === 1 ? same[0] : same.find((option) => /^(青少|青年部)/.test(option.replace(/\s+/g, '')));
}
/** The form with the member's name and small group filled in. A group the form does not list is left for them to choose. */
export function prefilledLink(form: Pick<FormRow, 'public_url' | 'prefill_url' | 'groups_json'>, me: Me): string {
  if (!form.prefill_url) return `${form.public_url}viewform`;
  const url = new URL(form.prefill_url);
  const groups = JSON.parse(form.groups_json) as string[];
  const mine = me.group === null ? undefined : optionFor(groups, me.group);
  for (const [key, value] of [...url.searchParams]) {
    if (value === NAME_MARK) url.searchParams.set(key, me.name);
    else if (key.startsWith('entry.') && groups.includes(value)) { if (mine) url.searchParams.set(key, mine); else url.searchParams.delete(key); }
  }
  return url.toString();
}

const READ_QUESTION = /讀經.*(完成|進度)/, READ_DONE = /^已經?完成/;
/**
 * Looks at the day's form once: the entry of 「今天讀經進度已經完成了嗎？」 with its 已經完成, and whether Google shows the form
 * without a sign-in. A page that could not be read is tried again on the next ask, at most once a minute.
 */
export async function readFormFacts(db: DatabaseSync, date: string, fetchPage: FormFetch, now: Date): Promise<void> {
  const form = openForm(db, date);
  if (!form || (form.facts_at !== null && (form.sign_in === 0 || now.getTime() - Date.parse(form.facts_at) < 60_000))) return;
  // Everybody opens the day in the same minutes: Google is asked once, and all wait for that answer.
  const asked = asking.get(form.form_id) ?? askFacts(db, form, fetchPage, now).finally(() => asking.delete(form.form_id));
  asking.set(form.form_id, asked);
  await asked;
}
const asking = new Map<string, Promise<void>>();
async function askFacts(db: DatabaseSync, form: FormRow, fetchPage: FormFetch, now: Date): Promise<void> {
  const keep = db.prepare('UPDATE church_forms SET read_entry = ?, sign_in = ?, facts_at = ? WHERE form_id = ?');
  try {
    const page = await fetchPage(`${form.public_url}viewform?hl=zh-TW`, { method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(6_000) });
    if (page.url && new URL(page.url).hostname === 'accounts.google.com') { keep.run(null, 1, now.toISOString(), form.form_id); return; }
    if (!page.ok) throw new Error('unreadable');
    const asked = parseFormPage(await page.text(), form.public_url).questions.find((question) => READ_QUESTION.test(question.title));
    const done = asked?.options.find((option) => READ_DONE.test(option));
    keep.run(asked && done ? JSON.stringify([`entry.${asked.id}`, done]) : null, 0, now.toISOString(), form.form_id);
  } catch { db.prepare('UPDATE church_forms SET facts_at = ? WHERE form_id = ?').run(now.toISOString(), form.form_id); }
}
function readLink(form: FormRow, link: string): string | null {
  if (!form.read_entry) return null;
  const [entry, done] = JSON.parse(form.read_entry) as [string, string];
  const url = new URL(link);
  url.searchParams.set('usp', 'pp_url'); url.searchParams.set(entry, done);
  return url.toString();
}

/**
 * Each person's answer on each day. One person is one name in one small group; their first answer of the day counts, and
 * on a day with two open forms the corrected one's answer is used when they gave one. From 2027 an answer sent earlier than
 * the day before, when the form had not been posted in LINE yet (whoever wrote the questions trying it), is in no number.
 */
const ANSWERS = `SELECT a.task_date, a.name_key, a.name, a.small_group, a.group_key, a.score, a.max_score, a.answered_at,
    ROW_NUMBER() OVER (PARTITION BY a.task_date, a.name_key, a.group_key ORDER BY ${LATEST}, a.answered_at, a.response_id) AS turn
  FROM church_answers a JOIN church_forms f ON f.form_id = a.form_id
  WHERE f.posted_at IS NOT NULL AND a.task_date >= ? AND a.task_date <= ?
    AND (a.task_date < '2027-01-01' OR a.answered_at >= MIN(strftime('%Y-%m-%dT16:00:00', a.task_date, '-2 days'), COALESCE(f.first_posted_at, '9999')))
    AND NOT EXISTS (SELECT 1 FROM tester_retakes t WHERE t.task_date = a.task_date AND t.name_key = a.name_key AND t.group_key = a.group_key AND a.answered_at <= t.after)`;

/** One person's own answers, one a day, the first: under the name and small group now, and under earlier ones while they held them. */
function answersOf(db: DatabaseSync, me: Me, from: string, to: string): Array<{ date: string; score: number | null; maxScore: number | null }> {
  const read = db.prepare(`SELECT task_date AS date, score, max_score AS maxScore, answered_at AS at FROM (${ANSWERS} AND a.name_key = ? AND a.group_key = ?) WHERE turn = 1`);
  const days = new Map<string, { date: string; score: number | null; maxScore: number | null; at: string }>();
  for (const held of [...(me.group ? [{ name: me.name, group: me.group, from: '', until: '9999' }] : []), ...(me.former ?? [])]) {
    for (const row of read.all(from, to, nameKey(held.name), groupKey(held.group)) as unknown as Array<{ date: string; score: number | null; maxScore: number | null; at: string }>) {
      const kept = days.get(row.date);
      if (row.at >= held.from && row.at <= held.until && (!kept || row.at < kept.at)) days.set(row.date, row);
    }
  }
  return [...days.values()].sort((one, two) => one.date < two.date ? -1 : 1).map(({ date, score, maxScore }) => ({ date, score, maxScore }));
}
const scored = (db: DatabaseSync, me: Me, from: string, to: string): DayPoints[] => answersOf(db, me, from, to).flatMap((day) => day.score === null ? [] : [{ date: day.date, points: Number(day.score) }]);

/** 再答一次 (光佑 2026-12-24, 測試者才有，到 2026-12-31): what a tester sent for this day until now is left out of every number, so the day is open again. The church's form keeps every answer. */
export function retakeDay(db: DatabaseSync, memberId: string, me: Me, date: string, nowIso: string): boolean {
  if (!me.group || date >= '2027-01-01') return false;
  // Another member under the same name in the same small group: the answer may be theirs, so nothing is cleared.
  const others = db.prepare('SELECT COALESCE(q.form_name, m.display_name) AS name, q.small_group AS grp FROM quiz_members q JOIN members m ON m.id = q.member_id WHERE q.member_id <> ? AND q.small_group IS NOT NULL AND (m.disabled_at IS NULL OR m.disabled_at = 0)').all(memberId) as Array<{ name: string; grp: string }>;
  if (others.some((other) => nameKey(other.name) === nameKey(me.name) && groupKey(other.grp) === groupKey(me.group!))) return false;
  db.prepare('INSERT INTO tester_retakes(member_id, task_date, name_key, group_key, after) VALUES(?, ?, ?, ?, ?) ON CONFLICT(task_date, name_key, group_key) DO UPDATE SET member_id = excluded.member_id, after = excluded.after').run(memberId, date, nameKey(me.name), groupKey(me.group), nowIso);
  return true;
}

/** A day on the reader's 答題: closed until the form is posted, then the link, then the score once the form has it. */
export function quizLinkView(db: DatabaseSync, me: Me, date: string, today: string): QuizLinkView {
  const form = date <= today ? openForm(db, date) : undefined;
  if (!form) return { date, status: 'none', url: null, readUrl: null, signIn: false, who: '', score: null, maxScore: null, needsGroup: false };
  const mine = answersOf(db, me, date, date)[0];
  const url = prefilledLink(form, me);
  return { date, status: mine ? 'answered' : 'open', url, readUrl: readLink(form, url), signIn: form.sign_in === 1, who: !form.prefill_url ? '' : me.group && optionFor(JSON.parse(form.groups_json) as string[], me.group) ? `${me.name}・${groupLabel(me.group)}` : `${me.name}。小組請自己選`, score: mine?.score ?? null, maxScore: mine?.maxScore ?? null, needsGroup: me.group === null };
}

/** Which days from `from` to `to` have an open form, and mine on them. */
export function quizDays(db: DatabaseSync, me: Me, from: string, to: string): QuizPointsMonth['days'] {
  const mine = new Map(answersOf(db, me, from, to).map((day) => [day.date, day.score]));
  return Object.fromEntries((db.prepare('SELECT DISTINCT task_date AS date FROM church_forms WHERE posted_at IS NOT NULL AND task_date >= ? AND task_date <= ? ORDER BY task_date').all(from, to) as Array<{ date: string }>)
    .map(({ date }) => [date, mine.has(date) ? { status: 'answered' as const, score: mine.get(date) ?? null } : { status: 'open' as const, score: null }]));
}

const sum = (days: DayPoints[]) => days.reduce((total, day) => total + day.points, 0);
interface WholeYear { days: DayPeople[]; trend: DayPeople[]; months: Array<{ month: string; people: number }>; groups: Map<string, DayPoints[]> }
/** Whose answer it is: a member's id, or the name and small group on the form when no member, or more than one, answers to them. */
function ownersOf(db: DatabaseSync): { version: string; of(name: string, group: string, at: string): string } {
  const now = db.prepare('SELECT q.member_id AS id, COALESCE(q.form_name, m.display_name) AS name, q.small_group AS grp FROM quiz_members q JOIN members m ON m.id = q.member_id WHERE q.small_group IS NOT NULL ORDER BY q.member_id').all() as Array<{ id: string; name: string; grp: string }>;
  const former = db.prepare("SELECT member_id AS id, form_name AS name, small_group AS grp, held_from AS \"from\", CASE still_used WHEN 1 THEN '9999' ELSE held_until END AS until FROM quiz_former_identities ORDER BY member_id, held_until").all() as Array<{ id: string; name: string; grp: string; from: string; until: string }>;
  const held = new Map<string, Array<{ id: string; from: string; until: string }>>();
  for (const one of [...now.map((row) => ({ ...row, from: '', until: '9999' })), ...former]) {
    const key = `${nameKey(one.name)}|${groupKey(one.grp)}`;
    held.set(key, [...held.get(key) ?? [], one]);
  }
  return {
    version: createHash('sha256').update(JSON.stringify([now, former])).digest('hex').slice(0, 16),
    of(name, group, at) {
      const key = `${name}|${group}`, ids = new Set((held.get(key) ?? []).filter((one) => at >= one.from && at <= one.until).map((one) => one.id));
      return ids.size === 1 ? `=${[...ids][0]}` : key;
    },
  };
}

export interface OldName { id: string; from: string; to: string; group: string; days: number; decided: boolean | null }
/** 改過名字的人, for an administrator: the name before and now, and how many days LINE still had the one before. */
export function oldNames(db: DatabaseSync, today: string): OldName[] {
  const rows = db.prepare(`SELECT f.rowid AS id, f.member_id AS member, f.form_name AS name, f.small_group AS grp, f.held_until AS until, f.still_used AS used, COALESCE(q.form_name, m.display_name) AS now, q.small_group AS nowGroup
    FROM quiz_former_identities f JOIN quiz_members q ON q.member_id = f.member_id JOIN members m ON m.id = f.member_id WHERE m.disabled_at IS NULL OR m.disabled_at = 0 ORDER BY f.held_until DESC`).all() as Array<{ id: number; member: string; name: string; grp: string; until: string; used: number | null; now: string; nowGroup: string | null }>;
  const current = db.prepare('SELECT q.member_id AS id, COALESCE(q.form_name, m.display_name) AS name, q.small_group AS grp FROM quiz_members q JOIN members m ON m.id = q.member_id WHERE q.small_group IS NOT NULL AND (m.disabled_at IS NULL OR m.disabled_at = 0)').all() as Array<{ id: string; name: string; grp: string }>;
  const late = db.prepare(`SELECT COUNT(DISTINCT task_date) AS n FROM (${ANSWERS} AND a.name_key = ? AND a.group_key = ? AND a.answered_at > ?) WHERE turn = 1`);
  return rows.flatMap((row) => {
    const same = (other: { name: string; grp: string | null }) => nameKey(other.name) === nameKey(row.name) && groupKey(other.grp ?? '') === groupKey(row.grp);
    // Changed back to it, or another member answers to it now: nothing to ask. What was answered stays, to be changed.
    if (row.used === null && current.some(same)) return [];
    const days = Number((late.get(`${today.slice(0, 4)}-01-01`, today, nameKey(row.name), groupKey(row.grp), row.until) as { n: number }).n);
    if (nameKey(row.name) === nameKey(row.now) && days === 0) return [];
    return [{ id: String(row.id), from: row.name, to: row.now, group: groupLabel(row.grp), days, decided: row.used === null ? null : row.used === 1 }];
  });
}
export function decideOldName(db: DatabaseSync, id: unknown, same: unknown): boolean {
  if (typeof id !== 'string' || !/^\d+$/.test(id) || typeof same !== 'boolean') return false;
  return Number(db.prepare('UPDATE quiz_former_identities SET still_used = ? WHERE rowid = ?').run(same ? 1 : 0, Number(id)).changes) === 1;
}

const years = new WeakMap<DatabaseSync, { key: string; value: WholeYear }>();
/**
 * What every member's page needs of the whole church, added up in one pass and kept until a form is read or posted again:
 * a year of 200 answers a day is 62,600 rows, and the pages of a whole congregation ask in the same minutes.
 */
function wholeYear(db: DatabaseSync, year: string, today: string): WholeYear {
  const seen = db.prepare('SELECT COUNT(*) AS n, MAX(synced_at) AS synced, MAX(posted_at) AS posted FROM church_forms').get() as { n: number; synced: string | null; posted: string | null };
  const answers = db.prepare("SELECT COUNT(*) || '/' || (SELECT COALESCE(MAX(after), '') FROM tester_retakes) AS n FROM church_answers").get() as { n: string };
  // One person under an earlier name or small group is one person (光佑 2026-12-25「人數不重複」).
  const owner = ownersOf(db);
  const key = [year, today, seen.n, seen.synced, seen.posted, answers.n, owner.version].join('|'), kept = years.get(db);
  if (kept?.key === key) return kept.value;
  const value: WholeYear = { days: [], trend: [], months: [], groups: new Map() };
  const ever = new Set<string>(); let inMonth = new Set<string>(), inDay = new Set<string>();
  for (const row of db.prepare(`SELECT task_date AS date, name_key AS name, group_key AS grp, score, answered_at AS at FROM (${ANSWERS}) WHERE turn = 1 ORDER BY task_date`).all(year, today) as unknown as Array<{ date: string; name: string; grp: string; score: number | null; at: string }>) {
    const person = owner.of(row.name, row.grp, row.at), month = row.date.slice(0, 7);
    if (value.days.at(-1)?.date !== row.date) { value.days.push({ date: row.date, people: 0 }); inDay = new Set(); }
    if (!inDay.has(person)) { inDay.add(person); value.days.at(-1)!.people += 1; }
    if (value.months.at(-1)?.month !== month) { value.months.push({ month, people: 0 }); inMonth = new Set(); }
    if (!inMonth.has(person)) { inMonth.add(person); value.months.at(-1)!.people += 1; }
    if (!ever.has(person)) { ever.add(person); if (value.trend.at(-1)?.date !== row.date) value.trend.push({ date: row.date, people: 0 }); value.trend.at(-1)!.people = ever.size; }
    if (row.score === null) continue;
    const group = value.groups.get(row.grp) ?? [];
    if (group.at(-1)?.date !== row.date) group.push({ date: row.date, points: 0 });
    group.at(-1)!.points += Number(row.score);
    value.groups.set(row.grp, group);
  }
  years.set(db, { key, value });
  return value;
}
/** The day a member first signed in, for the days before it: nobody missed those. Empty when it is not known or was before this year. */
export function memberSince(db: DatabaseSync, memberId: string, year: string): string {
  const row = db.prepare('SELECT MIN(created_at) AS at FROM identity_bindings WHERE member_id = ?').get(memberId) as { at: string | number | null } | undefined;
  // A Google sign-in is kept as milliseconds, an Apple one as a date.
  const at = row?.at == null ? Number.NaN : Number.isFinite(Number(row.at)) ? Number(row.at) : Date.parse(String(row.at));
  const joined = Number.isNaN(at) ? '' : new Date(at + 8 * 3_600_000).toISOString().slice(0, 10);
  return joined > `${year}-01-01` ? joined : '';
}
/** 積分: my days and points, my small group's points, and how many people in the church answered. */
export function quizPointsMonth(db: DatabaseSync, memberId: string, me: Me, month: string, today: string): QuizPointsMonth | null {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month > today.slice(0, 7)) return null;
  const first = `${month}-01`, last = `${month}-31`;
  const until = last < today ? last : today;
  const year = `${month.slice(0, 4)}-01-01`, end = `${month.slice(0, 4)}-12-31` < today ? `${month.slice(0, 4)}-12-31` : today;
  const church = wholeYear(db, year, end);
  const mine = scored(db, me, year, end);
  // 尚未加入小組 is no group: nobody has a tree with the others who chose it.
  const grouped = me.group !== null && !groupKey(me.group).startsWith(NO_GROUP);
  const ours = grouped && me.group ? church.groups.get(groupKey(me.group)) ?? [] : [];
  return { month, today, group: grouped && me.group ? groupLabel(me.group) : null, days: quizDays(db, me, first, until), since: memberSince(db, memberId, month.slice(0, 4)),
    // One person alone in the church that day is not shown as a number.
    church: church.days.filter((day) => day.date >= first && day.date <= until && day.people >= 2),
    people: { total: church.trend.at(-1)?.people ?? 0, trend: church.trend, months: church.months },
    myPoints: sum(mine), groupPoints: grouped ? sum(ours) : null, trend: { mine, group: ours },
    leaves: leavesSince(db, memberId, me.group, year, end), forest: forestOf(db, me.group, church.groups, today),
    points2026: Number((db.prepare("SELECT COALESCE(SUM(amount), 0) AS points FROM daily_point_entitlements WHERE active = 1 AND member_id = ? AND task_date < '2027-01-01'").get(memberId) as { points: number }).points),
    reading: readingMonth(db, memberId, me.group, month, today) };
}

/** A member without the invitation code: the days they read, and every other number empty. */
export function ownLeaves(db: DatabaseSync, memberId: string, today: string): QuizPointsMonth | null {
  const all = quizPointsMonth(db, memberId, { name: '', group: null }, today.slice(0, 7), today);
  return all && { ...all, days: {}, church: [], people: { total: 0, trend: [], months: [] }, forest: { points: [], mine: null, kinds: [] }, reading: { myPoints: 0, groupPoints: null, days: {}, devotions: 0 } as unknown as QuizPointsMonth['reading'] };
}

/** 好友: each friend's points since 1 January and the line they make, never a day's own score to look at. */
export function quizFriends(db: DatabaseSync, friends: ReadonlyArray<{ memberId: string } & Me>, today: string): QuizFriend[] {
  return friends.map((friend) => {
    const trend = scored(db, friend, `${today.slice(0, 4)}-01-01`, today);
    return { memberId: friend.memberId, points: sum(trend), trend };
  });
}

/** Everyone in the app who chose this small group; 「豐盛」 and 「豐盛小組」 are one. */
const togetherIn = (db: DatabaseSync, group: string | null): string[] => group === null ? [] : (db.prepare('SELECT q.member_id AS id, q.small_group AS grp FROM quiz_members q JOIN members m ON m.id = q.member_id WHERE q.small_group IS NOT NULL AND (m.disabled_at IS NULL OR m.disabled_at = 0) ORDER BY m.rowid').all() as Array<{ id: string; grp: string }>)
  .filter((row) => groupKey(row.grp) === groupKey(group)).map((row) => row.id);
const NO_GROUP = '尚未加入', /** The form's own last choice, no group. */ OTHER = '其他';

/** Each one's own place on the group's tree. Somebody new gets the next one; nobody's changes, and one who left keeps theirs for the day they come back. */
function placesOf(db: DatabaseSync, key: string, together: readonly string[]): Map<string, number> {
  const kept = new Map((db.prepare('SELECT member_id AS id, place FROM group_places WHERE group_key = ?').all(key) as Array<{ id: string; place: number }>).map((row) => [row.id, row.place]));
  for (const id of together) if (!kept.has(id)) {
    db.prepare('INSERT OR IGNORE INTO group_places(group_key, place, member_id) SELECT ?, COALESCE(MAX(place) + 1, 0), ? FROM group_places WHERE group_key = ?').run(key, id, key);
    kept.set(id, (db.prepare('SELECT place FROM group_places WHERE group_key = ? AND member_id = ?').get(key, id) as { place: number }).place);
  }
  return kept;
}

/** 小組改名: everybody keeps their place on the tree; where the new name has a tree already, they come after those on it. */
export function renameGroupPlaces(db: DatabaseSync, from: string, to: string): void {
  const [old, next] = [groupKey(from), groupKey(to)];
  if (old === next) return;
  const start = (db.prepare('SELECT COALESCE(MAX(place) + 1, 0) AS n FROM group_places WHERE group_key = ?').get(next) as { n: number }).n;
  db.prepare('INSERT OR IGNORE INTO group_places(group_key, place, member_id) SELECT ?, place + ?, member_id FROM group_places WHERE group_key = ?').run(next, start, old);
  db.prepare('DELETE FROM group_places WHERE group_key = ?').run(old);
}

/** Days read since 1 January: mine, and my small group's in the app added up. */
function leavesSince(db: DatabaseSync, memberId: string, group: string | null, year: string, today: string): QuizPointsMonth['leaves'] {
  const read = (members: string[]) => members.length === 0 ? 0 : Number((db.prepare(`SELECT COUNT(*) AS n FROM completions WHERE status = 'COMPLETED' AND task_date >= ? AND task_date <= ? AND member_id IN (${members.map(() => '?').join(',')})`).get(year, today, ...members) as { n: number }).n);
  const together = togetherIn(db, group);
  const places = group === null ? new Map<string, number>() : placesOf(db, groupKey(group), together);
  return { mine: read([memberId]), group: read(together), places: together.map((id) => places.get(id) ?? 0), place: places.get(memberId) ?? 0 };
}

/**
 * The church's forest: every group on the newest form, in an order only this server knows (the app also has the form's
 * list of names, and the same order would say whose points are whose), and 青年部 last so that the largest tree keeps its
 * own place in the picture. Points alone: nobody is told whose tree is whose but their own.
 */
function forestSalt(db: DatabaseSync): string {
  db.prepare('INSERT OR IGNORE INTO church_facts(name, value) VALUES(?, ?)').run('forest', randomBytes(16).toString('hex'));
  return (db.prepare('SELECT value FROM church_facts WHERE name = ?').get('forest') as { value: string }).value;
}
/**
 * One kind of tree for each group (src/ui/watercolor/treeKinds.ts), drawn by lot (光佑 2026-12-24 「抽籤」): the secret order
 * above is the draw. A group keeps the kind it drew when the form's list changes; a new group takes one nobody has.
 */
const TREE_KIND_COUNT = 27;
/** Chosen, not drawn: 青年部 is 梅 (光佑 2026-12-24). Whoever had drawn it draws again. */
const CHOSEN_KINDS: Readonly<Record<string, number>> = { [YOUTH_GROUP]: 3 };
function treeKinds(db: DatabaseSync, keys: readonly string[]): number[] {
  const kept = new Map((db.prepare("SELECT substr(name, 6) AS key, value FROM church_facts WHERE name LIKE 'tree:%'").all() as Array<{ key: string; value: string }>).map((row) => [row.key, Number(row.value)]));
  // Two groups of today's list never share a kind: the first keeps it, the other draws again.
  const taken = new Set<number>(), keeps = new Map<string, number>();
  for (const key of keys) { const chosen = CHOSEN_KINDS[key]; if (chosen !== undefined) { taken.add(chosen); keeps.set(key, chosen); } }
  for (const key of keys) { const own = kept.get(key); if (own !== undefined && !keeps.has(key) && !taken.has(own)) { taken.add(own); keeps.set(key, own); } }
  return keys.map((key, index) => {
    const own = keeps.get(key);
    if (own !== undefined) return own;
    let kind = index % TREE_KIND_COUNT;
    for (let tried = 0; taken.has(kind) && tried < TREE_KIND_COUNT; tried += 1) kind = (kind + 1) % TREE_KIND_COUNT;
    taken.add(kind);
    db.prepare('INSERT OR REPLACE INTO church_facts(name, value) VALUES(?, ?)').run(`tree:${key}`, String(kind));
    return kind;
  });
}
function forestOf(db: DatabaseSync, group: string | null, groups: WholeYear['groups'], today: string): QuizPointsMonth['forest'] {
  const newest = db.prepare("SELECT groups_json FROM church_forms WHERE task_date <= ? AND posted_at IS NOT NULL AND groups_json <> '[]' ORDER BY task_date DESC LIMIT 1").get(today) as { groups_json: string } | undefined;
  const keys = [...new Set((newest ? JSON.parse(newest.groups_json) as string[] : []).map(groupKey))].filter((key) => key && !key.startsWith(NO_GROUP) && !key.startsWith(OTHER) && key !== YOUTH_GROUP)
    .map((key) => ({ key, place: createHmac('sha256', forestSalt(db)).update(key).digest('hex') })).sort((one, two) => one.place < two.place ? -1 : 1).map(({ key }) => key);
  if (newest) keys.push(YOUTH_GROUP);
  const mine = group === null ? -1 : keys.indexOf(groupKey(group));
  return { points: keys.map((key) => sum(groups.get(key) ?? [])), mine: mine < 0 ? null : mine, kinds: treeKinds(db, keys) };
}

/** 舊版相容: 讀經積分 as the 2026-12-24 preview build reads it. */
function readingMonth(db: DatabaseSync, memberId: string, group: string | null, month: string, today: string): QuizPointsMonth['reading'] {
  const devotions = new Set((db.prepare('SELECT task_date FROM devotion_completions WHERE member_id = ? AND task_date >= ? AND task_date <= ?').all(memberId, `${month}-01`, `${month}-31`) as Array<{ task_date: string }>).map((row) => row.task_date));
  const together = togetherIn(db, group);
  return { myPoints: totalEarned(db, memberId), groupPoints: group ? together.reduce((all, id) => all + totalEarned(db, id), 0) : null, devotions: devotions.size,
    days: Object.fromEntries(readReadingDays(db, `${month}-01`, `${month}-31`, today, memberId).map((day) => [day.taskDate, { read: day.status === 'COMPLETED', devotion: devotions.has(day.taskDate) }])) };
}

export interface QuizStatsRow { group: string; name: string; days: number; points: number }
/**
 * 小組、答題天數、答題積分 for the 讀經統計 pages (光佑 2026-12-25「加幾個欄位就可以是 superset」), this year to date: each
 * member's own, the same numbers as 積分 in the app; then every answer on the forms that is no member's, by person. One whose
 * name is a member's but whose small group is not says so: it may be the same person, and only people can tell.
 */
export function quizStats(db: DatabaseSync, today: string, members: ReadonlyArray<Me>): { members: QuizStatsRow[]; others: QuizStatsRow[] } {
  const from = `${today.slice(0, 4)}-01-01`, names = new Set<string>(), held = new Map<string, Array<{ from: string; until: string }>>();
  const key = (name: string, group: string) => `${name}\n${group}`;
  const own = members.map((me) => {
    names.add(nameKey(me.name));
    for (const one of [...(me.group ? [{ name: me.name, group: me.group, from: '', until: '9999' }] : []), ...(me.former ?? [])]) {
      const at = key(nameKey(one.name), groupKey(one.group));
      held.set(at, [...held.get(at) ?? [], one]);
    }
    const days = answersOf(db, me, from, today);
    return { group: me.group ? groupLabel(me.group) : '', name: me.name, days: days.length, points: days.reduce((all, day) => all + (day.score ?? 0), 0) };
  });
  const others = new Map<string, QuizStatsRow>();
  for (const row of db.prepare(`SELECT name_key, group_key, name, small_group AS grp, score, answered_at AS at FROM (${ANSWERS}) WHERE turn = 1 ORDER BY answered_at`).all(from, today) as Array<{ name_key: string; group_key: string; name: string; grp: string; score: number | null; at: string }>) {
    const at = key(row.name_key, row.group_key);
    if (held.get(at)?.some((one) => row.at >= one.from && row.at <= one.until)) continue;
    const before = others.get(at);
    // The name and small group as last written.
    others.set(at, { group: groupLabel(row.grp), name: names.has(row.name_key) ? `${row.name.trim()} (同名，小組跟 App 不同)` : row.name.trim(), days: (before?.days ?? 0) + 1, points: (before?.points ?? 0) + Number(row.score ?? 0) });
  }
  return { members: own, others: [...others.values()].sort((one, two) => one.group.localeCompare(two.group, 'zh-Hant') || two.points - one.points || one.name.localeCompare(two.name, 'zh-Hant')) };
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
