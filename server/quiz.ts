import type { DatabaseSync, StatementSync } from 'node:sqlite';
import { timingSafeEqual } from 'node:crypto';
import { groupLabel, SMALL_GROUPS, type GroupAnsweringView, type JoinState, type MemberAccess, type QuizDayView, type QuizGroupMismatch, type QuizIdentitySetting, type QuizMonthSummary, type QuizResultView, type QuizScoreHistory, type QuizWeekView } from '../src/domain/quiz';
import { groupKey, nameKey, optionFor, renameGroupPlaces } from './quizResponses';
import { leftOutOf, type Congregation } from './congregation';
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
  /**
   * 試用不用登記 (光佑 2026-12-24「No hassle」): until 2027 every member has the switch 先收到測試版更新, and whoever turns it on is a
   * tester. Nobody is asked to report a name and wait.
   */
  openTrial?: boolean;
  /** The maintainer's switch: on for everyone, and new members start at the 加入 screen. */
  launched: boolean;
  /** The church's invitation code. Private settings; absent means no code is ever right. */
  inviteCode?: string;
  /** 邀請碼先不用 (光佑 2026-12-25; to be talked about again before the 2027 new year): unless this is on, whoever joins is in. */
  inviteNeeded?: boolean;
  /** No questions on Sundays. Only the fixture backend turns this off, so its flows run the same on any day. */
  sundayRest?: boolean;
  /**
   * 練習表單 (光佑 2026-12-14, 暫時；2027-01-01 前拿掉): test copies of past forms, private settings. Before launch, a day
   * a tester opens with no form gets one of these at random, so testers answer every day. Never the church's forms.
   */
  practiceForms?: readonly string[];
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
    CREATE TABLE IF NOT EXISTS quiz_former_identities (
      member_id TEXT NOT NULL,
      form_name TEXT NOT NULL,
      small_group TEXT NOT NULL,
      held_from TEXT NOT NULL,
      held_until TEXT NOT NULL,
      PRIMARY KEY (member_id, held_until)
    );
    CREATE TABLE IF NOT EXISTS quiz_2027_seen (member_id TEXT PRIMARY KEY, seen_on TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS quiz_group_renames (
      old_name TEXT NOT NULL,
      new_name TEXT NOT NULL,
      effective_date TEXT NOT NULL,
      created_at TEXT NOT NULL,
      applied_at TEXT,
      PRIMARY KEY (old_name, effective_date)
    );
  `);
  // 答題 v2 (光佑 2026-12-13): a day's answer is counted in the small group the member was in when they sent it, so
  // somebody changing group never moves a group's past numbers. Rows from before take the group as it is now, once.
  // 改名字 (2026-12-14): when the name was last changed on 我的帳戶; once in six months.
  if (!db.prepare("SELECT 1 FROM pragma_table_info('quiz_members') WHERE name = 'name_changed_at'").get()) db.exec('ALTER TABLE quiz_members ADD COLUMN name_changed_at TEXT');
  // 真實姓名 (光佑 2026-12-25): when the member said the name is their own; the change made then is not the one in six months.
  if (!db.prepare("SELECT 1 FROM pragma_table_info('quiz_members') WHERE name = 'name_confirmed_at'").get()) db.exec('ALTER TABLE quiz_members ADD COLUMN name_confirmed_at TEXT');
  // An earlier name still written in LINE after the change: 1, an administrator said it is them; 0, it is somebody else.
  if (!db.prepare("SELECT 1 FROM pragma_table_info('quiz_former_identities') WHERE name = 'still_used'").get()) db.exec('ALTER TABLE quiz_former_identities ADD COLUMN still_used INTEGER');
  const columns = db.prepare('PRAGMA table_info(quiz_submissions)').all() as Array<{ name: string }>;
  if (!columns.some((column) => column.name === 'small_group')) {
    db.exec(`ALTER TABLE quiz_submissions ADD COLUMN small_group TEXT;
      UPDATE quiz_submissions SET small_group = (SELECT q.small_group FROM quiz_members q WHERE q.member_id = quiz_submissions.member_id);`);
  }
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_quiz_submissions_group_date ON quiz_submissions(small_group, task_date);
    CREATE INDEX IF NOT EXISTS idx_quiz_submissions_date ON quiz_submissions(task_date, member_id);
    CREATE INDEX IF NOT EXISTS idx_quiz_members_group ON quiz_members(small_group);
  `);
  // 練習表單 (2026-12-14, 暫時): a day filled from the practice forms, so it is in no number and changes no group list.
  if (!db.prepare("SELECT 1 FROM pragma_table_info('quiz_forms') WHERE name = 'practice'").get()) db.exec('ALTER TABLE quiz_forms ADD COLUMN practice INTEGER NOT NULL DEFAULT 0');
}

/**
 * 週日試答 (光佑 2026-12-13, 暫時): a tester may answer a test form on a Sunday, and that answer is in no number:
 * 答題積分, the month's days, 一起答題. Every count of answers or forms carries this one condition. 練習表單 (2026-12-14,
 * 暫時) days are left out the same way, and so are kept out of the group lists read from the latest form.
 */
/**
 * One's own 答題積分 (光佑 2026-12-15「我昨天得 8 分、今天得 3 分，但積分還是顯示 8 分」): a practice day counts for the
 * tester who answered it, only Sundays are left out. Practice days exist before launch alone (dropPracticeAfterLaunch).
 */
export const notSundayOwn = (column: string) => `strftime('%w', ${column}) != '0'`;
export const notSunday = (column: string) => `(strftime('%w', ${column}) != '0' AND ${column} NOT IN (SELECT task_date FROM quiz_forms WHERE practice = 1))`;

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

/**
 * 換小組、改名字，分數跟著人走 (光佑 2026-12-13): the name and small group a member leaves are kept with the time they held
 * them, and what was answered under them in that time stays theirs. Only that time: taking another's name for a day
 * brings nothing of the other's along.
 */
function keepFormerIdentity(db: DatabaseSync, memberId: string, next: { name?: string; group?: string }, nowIso: string): void {
  const held = quizIdentity(db, memberId);
  if (held.group === null || ((next.name ?? held.name) === held.name && (next.group ?? held.group) === held.group)) return;
  const from = (db.prepare('SELECT MAX(held_until) AS at FROM quiz_former_identities WHERE member_id = ?').get(memberId) as { at: string | null }).at ?? '';
  db.prepare('INSERT OR REPLACE INTO quiz_former_identities(member_id, form_name, small_group, held_from, held_until) VALUES (?, ?, ?, ?, ?)').run(memberId, held.name, held.group, from, nowIso);
}
export interface FormerIdentity { name: string; group: string; from: string; until: string }
/** Who a member's answers are under: the name and small group now, and those before. Never sent to an app. */
export function answeringAs(db: DatabaseSync, memberId: string): { name: string; group: string | null; former: FormerIdentity[] } {
  return { ...quizIdentity(db, memberId), former: db.prepare(`SELECT form_name AS name, small_group AS "group", held_from AS "from", CASE still_used WHEN 1 THEN '9999' ELSE held_until END AS until FROM quiz_former_identities WHERE member_id = ? ORDER BY held_until`).all(memberId) as unknown as FormerIdentity[] };
}

/** 開放試用 (到 2026-12-31): whose app is the 2027 one, so that 答題提醒 reaches them and nobody whose app cannot open it. */
export function sawQuiz2027(db: DatabaseSync, memberId: string, today: string): void {
  db.prepare('INSERT INTO quiz_2027_seen(member_id, seen_on) VALUES (?, ?) ON CONFLICT(member_id) DO UPDATE SET seen_on = excluded.seen_on WHERE seen_on < excluded.seen_on').run(memberId, today);
}
export const quiz2027Members = (db: DatabaseSync, today: string): string[] =>
  (db.prepare('SELECT member_id AS id FROM quiz_2027_seen WHERE seen_on >= ?').all(shiftDate(today, -1)) as Array<{ id: string }>).map((row) => row.id);

/** The 加入 screen: name, small group, and the code or nothing. The name becomes the member's display name. */
/** 邀請碼先不用: whoever joined without one before is in as well, everywhere the state is asked. */
export function letReadersIn(db: DatabaseSync): void { db.prepare("UPDATE quiz_members SET join_state = 'invited' WHERE join_state = 'reading'").run(); }

export function joinMember(db: DatabaseSync, memberId: string, identity: { name: string; group: string }, invited: boolean, nowIso: string, ownName = false): void {
  keepFormerIdentity(db, memberId, identity, nowIso);
  db.prepare('UPDATE members SET display_name = ? WHERE id = ?').run(identity.name, memberId);
  saveMember(db, memberId, { ...identity, joinState: invited ? 'invited' : 'reading' }, nowIso);
  if (ownName) confirmName(db, memberId, nowIso);
}

/** 改名字 (光佑 2026-12-14): once in six months. The next day a member may change it, or null when they may now. */
export const NAME_CHANGE_DAYS = 183;
/** 改錯了 (審查 2026-12-14): within a day of a change the name may be corrected; the six months do not start again. */
export const NAME_CORRECTION_MS = 24 * 3_600_000;
export function nameChangeFrom(db: DatabaseSync, memberId: string, today: string, now: Date = new Date()): string | null {
  const changed = (db.prepare('SELECT name_changed_at FROM quiz_members WHERE member_id = ?').get(memberId) as { name_changed_at: string | null } | undefined)?.name_changed_at;
  if (!changed) return null;
  if (now.getTime() - Date.parse(changed) < NAME_CORRECTION_MS) return null;
  const next = shiftDate(changed.slice(0, 10), NAME_CHANGE_DAYS);
  return next > today ? next : null;
}
/** 真實姓名: asked once of everybody (光佑 2026-12-25). Null until they have answered. */
const nameConfirmed = (db: DatabaseSync, memberId: string): boolean => (db.prepare('SELECT name_confirmed_at AS at FROM quiz_members WHERE member_id = ?').get(memberId) as { at: string | null } | undefined)?.at != null;
function confirmName(db: DatabaseSync, memberId: string, nowIso: string): void { saveMember(db, memberId, {}, nowIso); db.prepare('UPDATE quiz_members SET name_confirmed_at = COALESCE(name_confirmed_at, ?) WHERE member_id = ?').run(nowIso, memberId); }
/** Another member has, or had, this name in this small group: the form cannot tell them apart. */
export function nameTaken(db: DatabaseSync, memberId: string, name: string, group: string | null): boolean {
  if (group === null || groupKey(group).startsWith('尚未加入')) return false;
  // Their earlier names too: a name counts from the first day, so whoever took it over would take the scores with it.
  const others = db.prepare(`SELECT COALESCE(q.form_name, m.display_name) AS name, q.small_group AS grp FROM quiz_members q JOIN members m ON m.id = q.member_id
      WHERE q.member_id <> ? AND q.small_group IS NOT NULL AND (m.disabled_at IS NULL OR m.disabled_at = 0)
    UNION ALL SELECT f.form_name, f.small_group FROM quiz_former_identities f JOIN members m ON m.id = f.member_id WHERE f.member_id <> ? AND (m.disabled_at IS NULL OR m.disabled_at = 0)`).all(memberId, memberId) as Array<{ name: string; grp: string }>;
  return others.some((other) => nameKey(other.name) === nameKey(name) && groupKey(other.grp) === groupKey(group));
}
/** 我的帳戶 → 「我的名字」「改」: the name on the form and in the app. Saving the same name again is no change. */
export function changeQuizName(db: DatabaseSync, memberId: string, name: unknown, today: string, nowIso: string, ownName = false): 'ok' | 'invalid' | 'too-soon' | 'taken' {
  if (typeof name !== 'string') return 'invalid';
  const trimmed = name.trim();
  if (trimmed.length < 1 || trimmed.length > 40) return 'invalid';
  const held = quizIdentity(db, memberId), first = ownName && !nameConfirmed(db, memberId);
  if (held.name === trimmed) { if (first) confirmName(db, memberId, nowIso); return 'ok'; }
  const changed = (db.prepare('SELECT name_changed_at FROM quiz_members WHERE member_id = ?').get(memberId) as { name_changed_at: string | null } | undefined)?.name_changed_at ?? null;
  // A typo is corrected within a day of the change, and the six months still count from that change.
  const correcting = changed !== null && Date.parse(nowIso) - Date.parse(changed) < NAME_CORRECTION_MS;
  if (!first && !correcting && nameChangeFrom(db, memberId, today, new Date(nowIso))) return 'too-soon';
  // An app from before does not know this answer, and saves as it always did.
  if (ownName && nameTaken(db, memberId, trimmed, held.group)) return 'taken';
  keepFormerIdentity(db, memberId, { name: trimmed }, nowIso);
  db.prepare('UPDATE members SET display_name = ? WHERE id = ?').run(trimmed, memberId);
  saveMember(db, memberId, { name: trimmed }, nowIso);
  if (first) confirmName(db, memberId, nowIso);
  else if (!correcting) db.prepare('UPDATE quiz_members SET name_changed_at = ? WHERE member_id = ?').run(nowIso, memberId);
  return 'ok';
}

export function acceptInvite(db: DatabaseSync, memberId: string, nowIso: string): void {
  saveMember(db, memberId, { joinState: 'invited' }, nowIso);
}

/** 我的帳戶 changes the small group alone; the name written on the form stays as it was. */
export function saveQuizIdentity(db: DatabaseSync, memberId: string, identity: { name?: string; group: string }, nowIso: string): void {
  keepFormerIdentity(db, memberId, identity, nowIso);
  saveMember(db, memberId, identity, nowIso);
}

/**
 * The small groups a member may save: the list of the latest form up to `date` that asks for one (a teacher may add
 * or rename a group; Sunday's test forms are left out), otherwise the list the 加入 screen offers. Never empty.
 */
export function quizGroupOptions(db: DatabaseSync, date: string): readonly string[] {
  // 答題 2027: the church's own forms come first (server/quizResponses.ts); a database without them yet reads as before.
  if (db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'church_forms'").get()) {
    const church = db.prepare("SELECT groups_json FROM church_forms WHERE task_date <= ? AND posted_at IS NOT NULL AND groups_json <> '[]' ORDER BY task_date DESC LIMIT 1").get(date) as { groups_json: string } | undefined;
    if (church) return [...new Set((JSON.parse(church.groups_json) as string[]).filter(Boolean).map(groupLabel))];
  }
  const rows = db.prepare(`SELECT task_date, form_url, form_json, read_at FROM quiz_forms WHERE task_date <= ? AND ${notSunday('task_date')} ORDER BY task_date DESC LIMIT 14`).all(date) as unknown as FormRow[];
  for (const row of rows) {
    const form = parsedForm(row);
    if (form?.groupEntry && form.groupOptions.length > 0) return form.groupOptions;
  }
  return SMALL_GROUPS;
}

/**
 * The 加入 screen's check (光佑 2026-12-13): the list it shows (quizGroupOptions, the same as 我的帳戶), and also the
 * spare list, because an app from before shows only that one and its new members must still get in.
 */
export function joinGroupOptions(db: DatabaseSync, date: string): readonly string[] {
  const groups = quizGroupOptions(db, date);
  return groups === SMALL_GROUPS ? groups : [...new Set([...groups, ...SMALL_GROUPS])];
}

/** A group name alone (我的帳戶), from the list a member may save. */
export function validGroup(group: unknown, groups: readonly string[]): string | null {
  return typeof group === 'string' && groups.includes(group) ? group : null;
}

/** 我的帳戶「我的小組」: the saved group, the list to choose from, and whether the saved one is no longer on it. */
export function quizIdentityView(db: DatabaseSync, memberId: string, date: string, now: Date = new Date()): QuizIdentitySetting {
  const identity = quizIdentity(db, memberId);
  const groupOptions = [...quizGroupOptions(db, date)];
  return { identity, groupOptions, stale: identity.group !== null && !groupOptions.some((group) => groupKey(group) === groupKey(identity.group!)), nameChangeFrom: nameChangeFrom(db, memberId, date, now), nameConfirmed: nameConfirmed(db, memberId) };
}

// ── a form that renames a small group ───────────────────────────────────────────────────────────────────────

/**
 * Saved groups the day's form does not list, with how many members hold each (光佑 2026-12-13), and what an
 * administrator answered: 「改成：<那份表單的某一組>」 or nothing yet. An answer that took effect stays listed as
 * `applied` (nobody holds the old name any more: 0 members), so the page can say it cannot be changed. A form whose
 * day is over is not asked about today's names: only what took effect on it is listed.
 */
export function groupMismatches(db: DatabaseSync, date: string, options: readonly string[], today: string): QuizGroupMismatch[] {
  if (options.length === 0) return [];
  const answers = db.prepare('SELECT old_name, new_name, applied_at FROM quiz_group_renames WHERE effective_date = ?').all(date) as Array<{ old_name: string; new_name: string; applied_at: string | null }>;
  const answered = new Map(answers.filter((row) => row.applied_at === null).map((row) => [row.old_name, row.new_name]));
  const held = date < today ? [] : db.prepare('SELECT small_group AS name, COUNT(*) AS members FROM quiz_members WHERE small_group IS NOT NULL GROUP BY small_group').all() as Array<{ name: string; members: number }>;
  const open = held.filter((row) => !options.includes(row.name)).map((row) => ({ name: row.name, members: Number(row.members), renameTo: answered.get(row.name) ?? null, applied: false }));
  const applied = answers.filter((row) => row.applied_at !== null && !open.some((item) => item.name === row.old_name)).map((row) => ({ name: row.old_name, members: 0, renameTo: row.new_name, applied: true }));
  return [...open, ...applied].sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
}

/** The groups a form's 所屬小組 question lists; none when it does not ask. */
const formGroupOptions = (form: QuizForm | null): string[] => form?.groupEntry ? form.groupOptions : [];

/**
 * 「確認對應」: the whole answer for one day's form, sent at once (nothing is saved at a tap on the list). Each old
 * name becomes the new one on the form's own day (Taipei), not before, so a form pasted for tomorrow leaves today
 * alone; `to` null is 先不改 (those members see 「請重選」 instead). One name that cannot be saved refuses them all.
 * An answer that already took effect cannot be changed: the members and their past answers carry the new name.
 */
export function setGroupRenames(db: DatabaseSync, date: string, renames: unknown, today: string, nowIso: string): { ok: true } | { error: 'QUIZ_FORM_MISSING' | 'INVALID_GROUP_RENAME' | 'GROUP_RENAME_APPLIED' } {
  const form = parsedForm(formRow(db, date));
  if (!form) return { error: 'QUIZ_FORM_MISSING' };
  const options = formGroupOptions(form);
  if (!Array.isArray(renames) || renames.length === 0) return { error: 'INVALID_GROUP_RENAME' };
  const answers: Array<{ from: string; to: string | null }> = [];
  for (const item of renames as Array<{ from?: unknown; to?: unknown } | null>) {
    const from = item?.from, to = item?.to ?? null;
    if (typeof from !== 'string' || !from || options.includes(from) || answers.some((answer) => answer.from === from)) return { error: 'INVALID_GROUP_RENAME' };
    if (!(to === null || (typeof to === 'string' && options.includes(to)))) return { error: 'INVALID_GROUP_RENAME' };
    answers.push({ from, to });
  }
  const applied = new Map((db.prepare('SELECT old_name, new_name FROM quiz_group_renames WHERE effective_date = ? AND applied_at IS NOT NULL').all(date) as Array<{ old_name: string; new_name: string }>).map((row) => [row.old_name, row.new_name]));
  if (answers.some((answer) => applied.has(answer.from) && applied.get(answer.from) !== answer.to)) return { error: 'GROUP_RENAME_APPLIED' };
  db.exec('BEGIN');
  try {
    for (const answer of answers) {
      if (applied.has(answer.from)) continue;
      if (answer.to === null) db.prepare('DELETE FROM quiz_group_renames WHERE old_name = ? AND effective_date = ? AND applied_at IS NULL').run(answer.from, date);
      else db.prepare(`INSERT INTO quiz_group_renames(old_name, new_name, effective_date, created_at) VALUES (?, ?, ?, ?)
        ON CONFLICT(old_name, effective_date) DO UPDATE SET new_name = excluded.new_name, created_at = excluded.created_at WHERE applied_at IS NULL`).run(answer.from, answer.to, date, nowIso);
    }
    db.exec('COMMIT');
  } catch (error) { db.exec('ROLLBACK'); throw error; }
  applyDueGroupRenames(db, today, nowIso);
  return { ok: true };
}

/**
 * Renames whose day has come. The group keeps its past: the members and the answers already counted under the old
 * name move to the new one together (a rename is the same group; a member changing group moves nothing).
 * The new name is checked against that day's form once more, as it is now: the teachers may have edited the form
 * after the answer (the server reads a form again when its day is opened). A name no longer on it is not applied:
 * the answer is dropped and logged once (no names in the log), the page asks again, and those members see 「請重選」.
 */
export function applyDueGroupRenames(db: DatabaseSync, today: string, nowIso: string): void {
  const due = db.prepare('SELECT old_name, new_name, effective_date FROM quiz_group_renames WHERE applied_at IS NULL AND effective_date <= ? ORDER BY effective_date').all(today) as Array<{ old_name: string; new_name: string; effective_date: string }>;
  for (const row of due) {
    if (!formGroupOptions(parsedForm(formRow(db, row.effective_date))).includes(row.new_name)) {
      db.prepare('DELETE FROM quiz_group_renames WHERE old_name = ? AND effective_date = ? AND applied_at IS NULL').run(row.old_name, row.effective_date);
      console.warn(`QUIZ_GROUP_RENAME_SKIPPED date=${row.effective_date} reason=NEW_NAME_NOT_ON_FORM`);
      continue;
    }
    db.prepare('UPDATE quiz_members SET small_group = ?, updated_at = ? WHERE small_group = ?').run(row.new_name, nowIso, row.old_name);
    db.prepare('UPDATE quiz_submissions SET small_group = ? WHERE small_group = ?').run(row.new_name, row.old_name);
    renameGroupPlaces(db, row.old_name, row.new_name);
    db.prepare('UPDATE quiz_group_renames SET applied_at = ? WHERE old_name = ? AND effective_date = ?').run(nowIso, row.old_name, row.effective_date);
  }
}

/** A day's form pasted again or taken off: the answers given for the form that was there, not yet in effect, go with it. */
const dropPendingGroupRenames = (db: DatabaseSync, date: string) => { db.prepare('DELETE FROM quiz_group_renames WHERE effective_date = ? AND applied_at IS NULL').run(date); };

export function quizIdentity(db: DatabaseSync, memberId: string): { name: string; group: string | null } {
  const row = memberRow(db, memberId);
  const member = db.prepare('SELECT display_name FROM members WHERE id = ?').get(memberId) as { display_name: string } | undefined;
  return { name: row?.form_name ?? member?.display_name ?? '', group: row?.small_group ?? null };
}

// ── the day's form ──────────────────────────────────────────────────────────────────────────────────────────

interface FormRow { task_date: string; form_url: string; form_json: string | null; read_at: number; }
const formRow = (db: DatabaseSync, date: string) => db.prepare('SELECT task_date, form_url, form_json, read_at FROM quiz_forms WHERE task_date = ?').get(date) as FormRow | undefined;
const parsedForm = (row: FormRow | undefined): QuizForm | null => { try { return row?.form_json ? JSON.parse(row.form_json) as QuizForm : null; } catch { return null; } };

/** `groupOptions` and `groupMismatches`: what 「確認對應」 on the page needs, on every read of the list (not only right after a paste). */
export interface QuizFormListing { date: string; url: string | null; title: string | null; questionCount: number | null; groupOptions: string[]; groupMismatches: QuizGroupMismatch[]; }
export type QuizFormSaved = QuizFormListing;
export function listQuizForms(db: DatabaseSync, from: string, to: string, today: string, sundayRest = true): QuizFormListing[] {
  const rows = new Map((db.prepare('SELECT task_date, form_url, form_json, read_at FROM quiz_forms WHERE task_date >= ? AND task_date <= ?').all(from, to) as unknown as FormRow[]).map((row) => [row.task_date, row]));
  const days: QuizFormListing[] = [];
  for (let date = from; date <= to; date = shiftDate(date, 1)) {
    if (sundayRest && weekday(date) === 0) continue; // no form on Sundays (a tester's list has them: 週日試答)
    const row = rows.get(date); const form = parsedForm(row);
    const groupOptions = formGroupOptions(form);
    // A practice day says so: the administrator still pastes the real form over it, and its groups are never mapped.
    const practice = Boolean(row) && practiceDay(db, date);
    days.push({ date, url: row ? `${row.form_url}viewform` : null, title: form ? `${practice ? '練習：' : ''}${form.scope || form.title}` : null, questionCount: form ? form.questions.length : null, groupOptions, groupMismatches: practice ? [] : groupMismatches(db, date, groupOptions, today) });
  }
  return days;
}

/** An administrator pastes the day's link; the form is read at once, so a wrong link is refused here and not at answer time. */
export async function setQuizForm(db: DatabaseSync, fetchPage: FormFetch, date: string, pasted: string, now: Date, today: string, sundayRest = true): Promise<QuizFormSaved | { error: QuizFormError['code'] | 'QUIZ_NO_SUNDAY' }> {
  if (sundayRest && weekday(date) === 0) return { error: 'QUIZ_NO_SUNDAY' };
  let form: QuizForm;
  try { form = await loadForm(fetchPage, pasted); } catch (error) { return { error: error instanceof QuizFormError ? error.code : 'QUIZ_FORM_UNREACHABLE' }; }
  // A real form pasted over a practice day: the practice answers go, so the testers answer the real one.
  if (practiceDay(db, date)) {
    db.prepare('DELETE FROM quiz_submissions WHERE task_date = ?').run(date);
    db.prepare('DELETE FROM quiz_send_attempts WHERE task_date = ?').run(date);
  }
  db.prepare(`INSERT INTO quiz_forms(task_date, form_url, form_json, read_at, updated_at, practice) VALUES (?, ?, ?, ?, ?, 0)
    ON CONFLICT(task_date) DO UPDATE SET form_url = excluded.form_url, form_json = excluded.form_json, read_at = excluded.read_at, updated_at = excluded.updated_at, practice = 0`)
    .run(date, form.baseUrl, JSON.stringify(form), now.getTime(), now.toISOString());
  dropPendingGroupRenames(db, date);
  const groupOptions = formGroupOptions(form);
  return { date, url: `${form.baseUrl}viewform`, title: form.scope || form.title, questionCount: form.questions.length, groupOptions, groupMismatches: groupMismatches(db, date, groupOptions, today) };
}

const practiceFilling = new Map<string, Promise<unknown>>();
/**
 * 練習表單 (暫時；2027-01-01 前拿掉): before launch, a day without a form gets a random practice form when a tester opens it.
 * A form an administrator pasted is never replaced; after launch nothing is filled.
 */
export async function fillPracticeForm(db: DatabaseSync, fetchPage: FormFetch, settings: QuizSettings, date: string, now: Date, random: () => number = Math.random): Promise<void> {
  const pool = settings.practiceForms ?? [];
  if (settings.launched || pool.length === 0 || formRow(db, date)) return;
  const running = practiceFilling.get(date);
  if (running) { await running; return; }
  // Written only if the day still has no form once the copy is read: a form an administrator pasted meanwhile stays.
  const filling = loadForm(fetchPage, pool[Math.floor(random() * pool.length) % pool.length]).then((form) => {
    db.prepare(`INSERT INTO quiz_forms(task_date, form_url, form_json, read_at, updated_at, practice) VALUES (?, ?, ?, ?, ?, 1)
      ON CONFLICT(task_date) DO NOTHING`).run(date, form.baseUrl, JSON.stringify(form), now.getTime(), now.toISOString());
  }, () => { /* the copy could not be read: the day stays without a form, and the next open tries again */ });
  practiceFilling.set(date, filling);
  try { await filling; } finally { practiceFilling.delete(date); }
}

/**
 * After launch no practice day is left: every one, past days included, goes with its answers, so a tester's own
 * 答題積分 (which counts practice days, notSundayOwn) and the days with questions are everyone's again.
 */
export function dropPracticeAfterLaunch(db: DatabaseSync, settings: QuizSettings, _date?: string): void {
  if (!settings.launched) return;
  for (const row of db.prepare('SELECT task_date FROM quiz_forms WHERE practice = 1').all() as Array<{ task_date: string }>) removeQuizForm(db, row.task_date);
}
const practiceDay = (db: DatabaseSync, date: string) => (db.prepare('SELECT practice FROM quiz_forms WHERE task_date = ?').get(date) as { practice: number } | undefined)?.practice === 1;
/**
 * 再答一次 is only for test forms: a practice day, or a tester's Sunday test form, and never after launch. A day with a
 * form an administrator pasted on a weekday is the church's form and is answered once.
 */
export function retakeAllowed(db: DatabaseSync, settings: QuizSettings, date: string): boolean {
  return !settings.launched && (practiceDay(db, date) || (weekday(date) === 0 && Boolean(formRow(db, date))));
}
/** On a practice day the copy's groups may be old names: a group the copy does not list is sent as 尚未加入小組 (or its first group). */
function sendGroup(db: DatabaseSync, date: string, form: QuizForm, group: string): string | null {
  if (!form.groupEntry) return group;
  const option = optionFor(form.groupOptions, group);
  if (option) return option;
  if (!practiceDay(db, date)) return null;
  return form.groupOptions.includes('尚未加入小組') ? '尚未加入小組' : form.groupOptions[0] ?? null;
}

/** 再答一次 (測試；2027-01-01 前拿掉): a tester's own answer for the day is cleared so the day opens again. */
export function clearOwnAnswer(db: DatabaseSync, memberId: string, date: string): boolean {
  if (sending.has(`${memberId}|${date}`)) return false;
  db.prepare('DELETE FROM quiz_send_attempts WHERE member_id = ? AND task_date = ?').run(memberId, date);
  return Number(db.prepare('DELETE FROM quiz_submissions WHERE member_id = ? AND task_date = ?').run(memberId, date).changes) > 0;
}

export function removeQuizForm(db: DatabaseSync, date: string): boolean {
  dropPendingGroupRenames(db, date);
  // A practice day's answers go with its form: without the row nothing would keep them out of the numbers.
  if (practiceDay(db, date)) {
    db.prepare('DELETE FROM quiz_submissions WHERE task_date = ?').run(date);
    db.prepare('DELETE FROM quiz_send_attempts WHERE task_date = ?').run(date);
  }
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
  const base = { date, scope: '', questions: [], identity: quizIdentity(db, memberId), groupOptions: [...SMALL_GROUPS] as string[], result: null, sendUncertain: false, groupStale: false };
  const sent = submission(db, memberId, date);
  if (sent) {
    const form = parsedForm(formRow(db, date));
    return { ...base, state: 'done', scope: form?.scope ?? '', result: resultView(sent), week: weekView(db, memberId, date) };
  }
  const week = weekView(db, memberId, date);
  // A tester's Sunday (週日試答) has questions only when a test form was pasted for it; otherwise it is Sunday as always.
  if (weekday(date) === 0 && (sundayRest || !formRow(db, date))) return { ...base, state: 'rest', week };
  const form = await currentForm(db, fetchPage, date, now);
  if (form === null) return { ...base, state: 'none', week };
  if (form === 'unavailable') return { ...base, state: 'unavailable', week };
  const formGroups = form.groupEntry && form.groupOptions.length > 0 ? form.groupOptions : null;
  // A saved group the day's form does not list (a teacher renamed it) cannot be sent. `groupStale` says so to the app
  // that sends the member to 我的帳戶; the group itself goes out empty, which is what an app from before asks again on.
  const groupStale = Boolean(formGroups && base.identity.group && optionFor(formGroups, base.identity.group) === undefined) && !practiceDay(db, date);
  const identity = groupStale ? { ...base.identity, group: null } : base.identity;
  return {
    ...base, state: 'open', scope: form.scope, identity, groupStale,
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
export type QuizSubmitError = 'QUIZ_NOT_OPEN' | 'QUIZ_GROUP_REQUIRED' | 'QUIZ_GROUP_STALE' | 'QUIZ_ANSWERS_INVALID' | 'QUIZ_REQUIRED_MISSING' | 'QUIZ_SUBMIT_IN_PROGRESS' | 'QUIZ_SUBMIT_FAILED' | 'QUIZ_SUBMIT_UNCERTAIN';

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
    // Judged by the form being answered, never by a later one already pasted: tomorrow's form cannot stop today.
    const sentFrom = { url: formRow(db, date)?.form_url ?? '', practice: practiceDay(db, date) };
    const group = sendGroup(db, date, form, identity.group);
    if (!group) return { error: 'QUIZ_GROUP_STALE' };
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
    try { link = await sendFormResponse(fetchPage, form, { name: identity.name, group }, clean); } catch (error) {
      if (error instanceof QuizFormError && error.code === 'QUIZ_SUBMIT_REJECTED') {
        db.prepare('DELETE FROM quiz_send_attempts WHERE member_id = ? AND task_date = ?').run(memberId, date);
        return { error: 'QUIZ_SUBMIT_FAILED' };
      }
      db.prepare("UPDATE quiz_send_attempts SET state = 'uncertain' WHERE member_id = ? AND task_date = ?").run(memberId, date);
      return { error: 'QUIZ_SUBMIT_UNCERTAIN' };
    }
    // A practice day's form replaced or taken away while this was on its way: the answer went to a test copy and is not
    // kept, so the day's real form is still answered.
    const after = formRow(db, date);
    if (sentFrom.practice && (!after || after.form_url !== sentFrom.url || !practiceDay(db, date))) {
      db.prepare('DELETE FROM quiz_send_attempts WHERE member_id = ? AND task_date = ?').run(memberId, date);
      return { error: 'QUIZ_SUBMIT_FAILED' };
    }
    // The form has the answer now: record it before reading the score, so a failed read never sends twice.
    db.prepare('INSERT INTO quiz_submissions(member_id, task_date, answers_json, score_url, question_count, submitted_at, small_group) VALUES (?, ?, ?, ?, ?, ?, ?)').run(memberId, date, JSON.stringify(clean), link, form.questions.length, now.toISOString(), identity.group);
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

/**
 * 舊版相容: the two-number 我的積分 card of the app before 答題 v2 (2026-12-13) reads this; the app now takes its
 * quiz numbers from /api/me/score-history. Kept until the next store version, then removed with its route.
 */
export function quizMonthSummary(db: DatabaseSync, memberId: string, month: string, today: string): QuizMonthSummary | null {
  if (!MONTH.test(month) || month > today.slice(0, 7)) return null;
  const from = `${month}-01`, to = month === today.slice(0, 7) ? today : `${month}-31`;
  const reading = db.prepare('SELECT COALESCE(SUM(amount), 0) AS total FROM daily_point_entitlements WHERE member_id = ? AND active = 1 AND task_date >= ? AND task_date <= ?').get(memberId, from, to) as { total: number };
  const quiz = db.prepare(`SELECT COALESCE(SUM(score), 0) AS total, COUNT(*) AS days FROM quiz_submissions WHERE member_id = ? AND task_date >= ? AND task_date <= ? AND ${notSundayOwn('task_date')}`).get(memberId, from, to) as { total: number; days: number };
  return { month, readingPoints: Number(reading.total), quizPoints: Number(quiz.total), quizDays: Number(quiz.days), formDays: formDates(db, memberId, from, to).length };
}

/** The days with questions: a form was there, or the member answered one since removed. Sundays never. */
function formDates(db: DatabaseSync, memberId: string, from: string, to: string): string[] {
  return (db.prepare(`SELECT task_date FROM (SELECT task_date FROM quiz_forms WHERE task_date >= ? AND task_date <= ?
    UNION SELECT task_date FROM quiz_submissions WHERE member_id = ? AND task_date >= ? AND task_date <= ?) WHERE ${notSundayOwn('task_date')}`).all(from, to, memberId, from, to) as Array<{ task_date: string }>).map((row) => row.task_date);
}

/**
 * 答題 on the 積分 page's one chart (光佑 2026-12-13): the running 答題積分 on the same days as the reading line
 * (`from`..`today`), and each month's points, days answered and days with questions. Two reads, both by key.
 */
export function quizScoreHistory(db: DatabaseSync, memberId: string, from: string | null, today: string): QuizScoreHistory {
  if (!from) return { points: [], months: [] };
  const scored = new Map((db.prepare(`SELECT task_date, COALESCE(score, 0) AS score FROM quiz_submissions WHERE member_id = ? AND task_date <= ? AND ${notSundayOwn('task_date')}`).all(memberId, today) as Array<{ task_date: string; score: number }>).map((row) => [row.task_date, Number(row.score)]));
  const withForm = new Set(formDates(db, memberId, from, today));
  let total = [...scored].filter(([date]) => date < from).reduce((sum, [, score]) => sum + score, 0);
  const points: number[] = [];
  const months = new Map<string, { points: number; answeredDays: number; formDays: number }>();
  for (let date = from; date <= today; date = shiftDate(date, 1)) {
    const score = scored.get(date);
    total += score ?? 0;
    points.push(total);
    const month = months.get(date.slice(0, 7)) ?? { points: 0, answeredDays: 0, formDays: 0 };
    month.points += score ?? 0;
    if (score !== undefined) month.answeredDays += 1;
    if (withForm.has(date)) month.formDays += 1;
    months.set(date.slice(0, 7), month);
  }
  return { points, months: [...months].map(([month, value]) => ({ month, ...value })) };
}

/**
 * 全教會一起答題 as the app before 答題 v2 asks for it (no `side`): how many members answered each day. Only members
 * with the code count: an account from before, or one that joined with it; a member reading without a code is never
 * in the number.
 */
export function quizAnswerersByDate(db: DatabaseSync, from: string, to: string, scope: Congregation = 'main'): Map<string, number> {
  return new Map(sideAnswerers(db, from, to, scope, '').map((row) => [row.date, row.answered]));
}

interface AnswererRow { date: string; answered: number; mine: number; }
// The 積分 page asks for these counts on every visit: each statement is compiled once per database, not per request
// (compiling was most of the time a count took).
const compiled = new WeakMap<DatabaseSync, Map<string, StatementSync>>();
function prepared(db: DatabaseSync, sql: string): StatementSync {
  let statements = compiled.get(db);
  if (!statements) { statements = new Map(); compiled.set(db, statements); }
  let statement = statements.get(sql);
  if (!statement) { statement = db.prepare(sql); statements.set(sql, statement); }
  return statement;
}
function sideAnswerers(db: DatabaseSync, from: string, to: string, scope: Congregation, memberId: string): AnswererRow[] {
  // 主堂 is the whole church; 青年 leaves out the members who chose 主堂 (server/congregation.ts), as its readers did.
  // Three reads by index, none per answer: every answer of each day (the day index alone), the answers of the few
  // members who are left out (by member), and the viewer's own days. Sundays are dropped once per day: written on
  // MIN(task_date), because SQLite moves a HAVING on the grouped column itself into the WHERE and then works the
  // weekday out for every answer (measured: 3.4 ms against 0.9 ms). A month of a thousand members takes about one
  // millisecond (tests/server/quizV2.test.ts).
  const leftOut = ['SELECT id FROM members WHERE disabled_at IS NOT NULL AND disabled_at != 0', "SELECT member_id FROM quiz_members WHERE join_state IN ('pending', 'reading')", leftOutOf(scope)].filter(Boolean).join(' UNION ');
  const all = prepared(db, `SELECT task_date AS date, COUNT(*) AS answered FROM quiz_submissions INDEXED BY idx_quiz_submissions_date
    WHERE task_date >= ? AND task_date <= ? GROUP BY task_date HAVING ${notSunday('MIN(task_date)')}`).all(from, to) as Array<{ date: string; answered: number }>;
  const out = new Map((prepared(db, `SELECT task_date AS date, COUNT(*) AS answered FROM quiz_submissions
    WHERE member_id IN (${leftOut}) AND task_date >= ? AND task_date <= ? GROUP BY task_date`).all(from, to) as Array<{ date: string; answered: number }>).map((row) => [row.date, Number(row.answered)]));
  const mine = new Set((prepared(db, `SELECT task_date AS date FROM quiz_submissions WHERE member_id = ? AND task_date >= ? AND task_date <= ? AND member_id NOT IN (${leftOut})`).all(memberId, from, to) as Array<{ date: string }>).map((row) => row.date));
  return all.map((row) => ({ date: row.date, answered: Number(row.answered) - (out.get(row.date) ?? 0), mine: mine.has(row.date) ? 1 : 0 })).filter((row) => row.answered > 0);
}

/** The day's answers counted in one small group: the group each member was in when they sent theirs. */
function groupAnswerers(db: DatabaseSync, from: string, to: string, group: string, memberId: string): AnswererRow[] {
  const rows = prepared(db, `SELECT task_date AS date, COUNT(*) AS answered, COALESCE(SUM(member_id = ?), 0) AS mine FROM quiz_submissions
    WHERE small_group = ? AND task_date >= ? AND task_date <= ? GROUP BY task_date HAVING ${notSunday('MIN(task_date)')}`).all(memberId, group, from, to) as Array<{ date: string; answered: number; mine: number }>;
  return rows.map((row) => ({ date: row.date, answered: Number(row.answered), mine: Number(row.mine) }));
}

/**
 * The one place the privacy floor is written (光佑 2026-12-13). A day's number is shown only when, with the viewer
 * left out, enough others answered: 2 for 青年 and 全教會, 3 for a small group, whose members know how many they
 * are (so a group of four or fewer hardly ever shows a number, on purpose). Otherwise null, and the app says only
 * 「人數先不顯示」. A day everybody answered shows like any other once it is over the floor.
 */
export function publicCount(answered: number, iAnswered: boolean, scope: 'side' | 'group' = 'side'): number | null {
  return answered - (iAnswered ? 1 : 0) >= (scope === 'group' ? 3 : 2) ? answered : null;
}

export type QuizSide = 'main' | 'youth' | 'all' | 'group' | 'auto';
export const isQuizSide = (value: unknown): value is QuizSide => value === 'main' || value === 'youth' || value === 'all' || value === 'group' || value === 'auto';

/**
 * 一起答題 (光佑 2026-12-13): how many answered each day, in my small group, 青年 or the whole church. Numbers of
 * people and nothing else: no group size, no rate, no rank, no names. `auto` is the first load: my group when I have
 * one, otherwise my own side, so the page asks once. The shape is the reading card's, with its prizes left empty.
 */
export function groupAnswering(db: DatabaseSync, memberId: string, month: string, today: string, side: QuizSide, own: Congregation): GroupAnsweringView | { error: 'INVALID_MONTH' | 'NO_SMALL_GROUP' } {
  if (!MONTH.test(month) || month > today.slice(0, 7)) return { error: 'INVALID_MONTH' };
  const group = memberRow(db, memberId)?.small_group ?? null;
  // 小組那一格拿掉 (光佑 2026-12-14「小組的那個積分 tab 拿掉」：小組人少，每天幾人答了等於點名): `auto` is my own side.
  // `group` is still answered for an app from before, which has the button until it updates.
  const scope: 'main' | 'youth' | 'group' = side === 'auto' ? own : side === 'all' ? 'main' : side;
  if (scope === 'group' && !group) return { error: 'NO_SMALL_GROUP' };
  const first = `${month}-01`;
  const last = month === today.slice(0, 7) ? today : shiftDate(`${shiftMonth(month)}-01`, -1);
  const yesterday = shiftDate(today, -1);
  // One read: the month, and (on the 1st, or for a past month) today and yesterday with it.
  const from = yesterday < first ? yesterday : first, to = today > last ? today : last;
  const rows = scope === 'group' ? groupAnswerers(db, from, to, group!, memberId) : sideAnswerers(db, from, to, scope, memberId);
  const shown = new Map(rows.map((row) => [row.date, publicCount(row.answered, row.mine > 0, scope === 'group' ? 'group' : 'side')]));
  const days: GroupAnsweringView['days'] = [];
  for (let date = first; date <= last; date = shiftDate(date, 1)) if (weekday(date) !== 0) days.push({ date, readers: shown.get(date) ?? null });
  return {
    scope, ...(scope === 'group' ? { groupName: group! } : {}), myGroup: group, month, today,
    todayReaders: shown.get(today) ?? null, yesterdayReaders: shown.get(yesterday) ?? null, days,
    // 人次 adds up the shown days only, so a hidden day can never be worked out from the total.
    monthReads: days.reduce((total, day) => total + (day.readers ?? 0), 0),
    busiest: null, qualifyingDays: 0, prizes: [], myDaysThisMonth: 0, metric: 'quiz',
  };
}
const shiftMonth = (month: string) => { const [year, value] = month.split('-').map(Number); return new Date(Date.UTC(year, value, 1, 12)).toISOString().slice(0, 7); };

/** Whether today still waits for this member's answer (the red dot on 答題). */
export function quizWaiting(db: DatabaseSync, memberId: string, date: string, sundayRest = true): boolean {
  return !(sundayRest && weekday(date) === 0) && Boolean(formRow(db, date)) && !submission(db, memberId, date);
}
