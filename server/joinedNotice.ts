import type { DatabaseSync } from 'node:sqlite';
import type { AdminAlert } from './adminAlert';

/**
 * 誰加入了 (光佑 2026-12-12「一天推送一次說誰加入了」): at 20:00 Taipei the owner's own devices get one notice with
 * everybody who signed in for the first time since the notice before. A day nobody joined sends nothing. The end of
 * each notice is kept in the database, so a restart neither repeats a name nor loses one.
 */
export const JOINED_HOUR = 20;
const NAMES_SHOWN = 6, /** A minute apart. */ TRIES = 10;
const DAY_MS = 24 * 3600_000;

/** The latest 20:00 Taipei that has passed, as UTC. */
export function lastJoinedCheck(now: Date): Date {
  const shifted = now.getTime() + 8 * 3600_000;
  const today = Math.floor(shifted / DAY_MS) * DAY_MS + JOINED_HOUR * 3600_000;
  return new Date((shifted >= today ? today : today - DAY_MS) - 8 * 3600_000);
}

export interface Joined { name: string; group: string | null }

/** A Google sign-in is stored as milliseconds (server/routes.ts), an Apple one as ISO text. */
const AT = "CASE WHEN created_at LIKE '%-%' THEN created_at ELSE strftime('%Y-%m-%dT%H:%M:%fZ', CAST(created_at AS REAL) / 1000, 'unixepoch') END";

/** First sign-ins from `since` up to `until`. A second account linked later is no new member, nor is a store's test device (a disabled member). */
export function joinedBetween(db: DatabaseSync, since: string, until: string): Joined[] {
  return (db.prepare(`SELECT m.display_name AS name, q.small_group AS grp FROM (SELECT member_id, MIN(${AT}) AS at FROM identity_bindings GROUP BY member_id) b
    JOIN members m ON m.id = b.member_id LEFT JOIN quiz_members q ON q.member_id = b.member_id WHERE b.at >= ? AND b.at < ? AND (m.disabled_at IS NULL OR m.disabled_at = 0) ORDER BY b.at`)
    .all(since, until) as Array<{ name: string; grp: string | null }>).map((row) => ({ name: row.name, group: row.grp }));
}

export function joinedText(people: readonly Joined[]): { title: string; body: string } {
  const shown = people.slice(0, NAMES_SHOWN).map(({ name, group }) => group ? `${name} (${group})` : name).join('、');
  return { title: `新加入竹科聖經 ${people.length} 人`, body: people.length > NAMES_SHOWN ? `${shown}，還有 ${people.length - NAMES_SHOWN} 人` : shown };
}

export function createJoinedNotice(options: { db: DatabaseSync; alert: AdminAlert; now?: () => Date; intervalMs?: number }) {
  const { db } = options;
  const now = options.now ?? (() => new Date());
  db.exec('CREATE TABLE IF NOT EXISTS joined_notices (until TEXT PRIMARY KEY)');
  let tries = { until: '', count: 0 };
  let timer: ReturnType<typeof setInterval> | null = null;
  const tick = async (): Promise<number> => {
    const until = lastJoinedCheck(now()).toISOString();
    const last = (db.prepare('SELECT MAX(until) AS until FROM joined_notices').get() as { until: string | null }).until;
    if (last !== null && last >= until) return 0;
    // Written first, so a crash never says the same names twice; taken back when every phone refused it.
    db.prepare('INSERT INTO joined_notices(until) VALUES (?)').run(until);
    const people = joinedBetween(db, last ?? new Date(Date.parse(until) - DAY_MS).toISOString(), until);
    if (people.length === 0) return 0;
    const told = await options.alert({ ...joinedText(people), key: `joined:${until.slice(0, 10)}` }).catch(() => ({ sent: 0, failed: 1 }));
    if (told.sent > 0 || told.failed === 0) return people.length;
    tries = tries.until === until ? { until, count: tries.count + 1 } : { until, count: 1 };
    if (tries.count < TRIES) db.prepare('DELETE FROM joined_notices WHERE until = ?').run(until);
    return 0;
  };
  const safeTick = () => { tick().catch(() => { console.warn('JOINED_NOTICE_FAILED'); }); };
  return {
    tick,
    start() {
      if (timer) return;
      timer = setInterval(safeTick, options.intervalMs ?? 60_000);
      (timer as { unref?: () => void }).unref?.();
      safeTick();
    },
    stop() { if (timer) clearInterval(timer); timer = null; },
  };
}
