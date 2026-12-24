import type { DatabaseSync } from 'node:sqlite';
import { answersOpenNotificationText } from '../src/domain/friendNotificationText';
import { memberAccess, quizIdentity, type QuizSettings } from './quiz';
import { quizLinkView, someoneAnswered } from './quizResponses';

/**
 * 答題提醒 (光佑 2026-12-24, 第十七版 f2, g4): 「今日答題已開放」, once, to whoever finished today's reading before the form
 * was open and has not answered. On unless the member turned it off. Whoever reads later is not told: finishing the
 * reading opens the form by itself. Rides on the device tokens the reminders already have.
 */
export function ensureAnswerReminderSchema(db: DatabaseSync): void {
  db.exec(`CREATE TABLE IF NOT EXISTS answer_reminders (member_id TEXT PRIMARY KEY, enabled INTEGER NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS answer_pushes (task_date TEXT PRIMARY KEY, told_at TEXT NOT NULL);`);
}
export function answerReminderOn(db: DatabaseSync, memberId: string): boolean {
  return (db.prepare('SELECT enabled FROM answer_reminders WHERE member_id = ?').get(memberId) as { enabled: number } | undefined)?.enabled !== 0;
}
export function saveAnswerReminder(db: DatabaseSync, memberId: string, enabled: boolean, nowIso: string): void {
  db.prepare('INSERT INTO answer_reminders(member_id, enabled, updated_at) VALUES(?, ?, ?) ON CONFLICT(member_id) DO UPDATE SET enabled = excluded.enabled, updated_at = excluded.updated_at').run(memberId, enabled ? 1 : 0, nowIso);
}

const FRESH_MS = 30 * 60_000;
export interface AnswerPushSenders { android?: (token: string, alert: AnswerAlert) => Promise<unknown>; ios?: (token: string, alert: AnswerAlert) => Promise<unknown> }
interface AnswerAlert { title: string; body: string; data: Record<string, string>; collapseId: string; collapseKey: string }

/** Asked whenever a form may have opened; the first time a day's form is seen open it tells those who have read, and never again. */
export async function notifyAnswersOpen(db: DatabaseSync, senders: AnswerPushSenders, input: { date: string; settings: QuizSettings; passages: string; nowIso: string }): Promise<{ sent: number; failed: number }> {
  const form = db.prepare('SELECT MIN(COALESCE(first_posted_at, posted_at)) AS at FROM church_forms WHERE task_date = ? AND posted_at IS NOT NULL').get(input.date) as { at: string | null };
  const now = Date.parse(input.nowIso), seven = Date.parse(`${input.date}T07:00:00+08:00`);
  // Opened before seven: asked again every minute (the sheet's sync), and told at seven.
  if (form.at === null || now < seven) return { sent: 0, failed: 0 };
  // Kept before sending: a link posted twice in a row never rings twice. A form opened at night tells nobody.
  if (Number(db.prepare('INSERT OR IGNORE INTO answer_pushes(task_date, told_at) VALUES(?, ?)').run(input.date, input.nowIso).changes) === 0) return { sent: 0, failed: 0 };
  // Late at night, or long open already (this server was away, or is new): it is no news any more.
  if ((new Date(now).getUTCHours() + 8) % 24 >= 22 || now - Math.max(seven, Date.parse(form.at)) > FRESH_MS) return { sent: 0, failed: 0 };
  const read = db.prepare("SELECT DISTINCT c.member_id AS id FROM completions c JOIN members m ON m.id = c.member_id WHERE c.task_date = ? AND c.status = 'COMPLETED' AND m.disabled_at IS NULL").all(input.date) as Array<{ id: string }>;
  const text = answersOpenNotificationText(input.passages);
  let sent = 0, failed = 0;
  for (const { id } of read) {
    if (!memberAccess(db, id, input.settings, false).quiz || !answerReminderOn(db, id)) continue;
    const me = quizIdentity(db, id);
    // Without a small group no answer is known to be theirs; one under the same name is taken for it.
    if (quizLinkView(db, me, input.date, input.date).status !== 'open' || (!me.group && someoneAnswered(db, me.name, input.date))) continue;
    const tokens = db.prepare('SELECT token, platform FROM device_delivery_tokens WHERE member_id = ? AND revoked_at IS NULL').all(id) as Array<{ token: string; platform: string }>;
    await Promise.all(tokens.map(async ({ token, platform }) => {
      try {
        const send = platform === 'IOS' ? senders.ios : platform === 'ANDROID' ? senders.android : undefined;
        if (!send) return;
        // Tapped, it opens that day, as the morning reminder does.
        await send(token, { ...text, data: { kind: 'READING', memberId: id, taskDate: input.date, targetId: 'answers', reminderId: `reading:${id}:${input.date}` }, collapseId: `answers:${input.date}`, collapseKey: `answers:${input.date}` });
        sent += 1;
      } catch (error) { failed += 1; console.warn('ANSWER_PUSH_FAILED', /^[A-Z][A-Z0-9_]*/.exec(error instanceof Error ? error.message : '')?.[0] ?? 'TRANSPORT_ERROR'); }
    }));
  }
  return { sent, failed };
}
